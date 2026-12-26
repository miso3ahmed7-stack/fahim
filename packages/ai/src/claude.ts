import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { AiError, readAnswer, twice, type Ai, type AiRequest, type Usage } from './index.ts';

/** Dollars for a million tokens. */
const PRICES = {
  'claude-opus-5-6': { input: 4, cached: 0.2, output: 20 },
  'claude-sonnet-5-6': { input: 2, cached: 0.1, output: 10 },
};
export type ClaudeModel = keyof typeof PRICES;
const CACHE_WRITE = 1.25;

/** What some tokens cost on a model. Also used for the estimate shown before anything is spent. */
export const claudeCost = (model: ClaudeModel, t: { input: number; written?: number; cached?: number; output: number }) => {
  const p = PRICES[model];
  return (t.input * p.input + (t.written ?? 0) * p.input * CACHE_WRITE + (t.cached ?? 0) * p.cached + t.output * p.output) / 1e6;
};

export function claude(apiKey: string, model: ClaudeModel, baseURL?: string): Ai & { check(): Promise<void> } {
  const client = new Anthropic({ apiKey, maxRetries: 4, ...(baseURL ? { baseURL } : {}) });

  async function askOnce<T>(request: AiRequest<T>, signal?: AbortSignal): Promise<{ data: T; usage: Usage }> {
    const system: Anthropic.Beta.BetaTextBlockParam[] = [{ type: 'text', text: request.system }];
    if (request.context) system.push({ type: 'text', text: request.context, cache_control: { type: 'ephemeral' } });
    const message = await client.beta.messages
      .stream(
        {
          model,
          max_tokens: 64000,
          system,
          messages: [{ role: 'user', content: request.prompt.map((p) => ('text' in p ? { type: 'text' as const, text: p.text } : { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: p.image.toString('base64') } })) }],
          output_config: { effort: request.effort ?? 'medium', format: { type: 'json_schema', schema: betaZodOutputFormat(request.schema).schema } },
          // A medical slide can be declined by mistake. Another Claude model then answers the same request.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        },
        { signal },
      )
      .finalMessage();
    if (message.stop_reason === 'refusal') throw new AiError('refused');
    if (message.stop_reason !== 'end_turn') throw new AiError('invalid', `stopped: ${message.stop_reason}`);
    const text = message.content.findLast((b) => b.type === 'text')?.text ?? '';
    const u = message.usage;
    const [written, cached] = [u.cache_creation_input_tokens ?? 0, u.cache_read_input_tokens ?? 0];
    return {
      data: readAnswer(text, request.schema),
      usage: { model: message.model, input: u.input_tokens + written, cached, output: u.output_tokens, cost: claudeCost(model, { input: u.input_tokens, written, cached, output: u.output_tokens }) },
    };
  }
  return {
    parallel: 4,
    slidesAtOnce: 8,
    canReview: true,
    ask: (request, signal) => twice(() => askOnce(request, signal)).catch(explain),
    check: () => client.models.retrieve(model).then(() => {}, explain),
  };
}

function explain(error: unknown): never {
  if (error instanceof AiError || error instanceof Anthropic.APIUserAbortError) throw error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) throw new AiError('key');
  if (error instanceof Anthropic.RateLimitError) throw new AiError('busy', error.message);
  if (error instanceof Anthropic.APIConnectionError) throw new AiError('offline', error.message);
  // An empty balance arrives as an ordinary bad request, so its words are the only sign of it.
  if (error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.message)) throw new AiError('credit');
  if (error instanceof Anthropic.InternalServerError) throw new AiError('busy', error.message);
  throw error;
}
