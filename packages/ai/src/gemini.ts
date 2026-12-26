import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import { AiError, readAnswer, twice, type Ai, type AiRequest, type Usage } from './index.ts';

const HOST = 'https://generativelanguage.googleapis.com';
export const GEMINI_TEXT = 'gemini-3.8-flash';
const TRIES = 5;

const Answer = z.object({
  candidates: z.array(z.object({ finishReason: z.string().optional(), content: z.object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional(), inlineData: z.object({ mimeType: z.string(), data: z.string() }).optional() })).default([]) }).optional() })).default([]),
  usageMetadata: z.object({ promptTokenCount: z.number().default(0), cachedContentTokenCount: z.number().default(0), candidatesTokenCount: z.number().default(0), thoughtsTokenCount: z.number().default(0) }).partial().optional(),
});
const Failure = z.object({ error: z.object({ message: z.string().default(''), details: z.array(z.object({ retryDelay: z.string().optional() })).default([]) }) });

/** One request to Google. The free plan allows few requests a minute, so a "too many" answer waits and tries again. */
export async function callGemini(apiKey: string, model: string, body: object, signal?: AbortSignal, host = HOST) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${host}/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(body), signal: signal ?? null }).catch((error: Error) => {
      if (signal?.aborted) throw error;
      throw new AiError('offline', error.message);
    });
    const json: unknown = await response.json().catch(() => null);
    if (response.ok) return Answer.parse(json);
    const failure = Failure.safeParse(json).data?.error;
    if (response.status === 401 || response.status === 403 || (response.status === 400 && /api key/i.test(failure?.message ?? ''))) throw new AiError('key', failure?.message);
    const seconds = Number.parseFloat(failure?.details.find((d) => d.retryDelay)?.retryDelay ?? '') || 8 * attempt;
    // A long wait means the day's allowance is finished, not the minute's.
    if ((response.status !== 429 && response.status < 500) || attempt === TRIES || seconds > 90) throw new AiError(response.status === 429 ? 'credit' : response.status >= 500 ? 'busy' : 'invalid', failure?.message);
    await wait(seconds * 1000, undefined, signal ? { signal } : {});
  }
}

export function gemini(apiKey: string, host = HOST): Ai & { check(): Promise<void> } {
  async function askOnce<T>(request: AiRequest<T>, signal?: AbortSignal): Promise<{ data: T; usage: Usage }> {
    const schema = z.toJSONSchema(request.schema);
    delete schema.$schema; // Google refuses keywords it does not know
    const parts = [...(request.context ? [{ text: request.context }] : []), ...request.prompt.map((p) => ('text' in p ? p : { inlineData: { mimeType: 'image/jpeg', data: p.image.toString('base64') } }))];
    const answer = await callGemini(apiKey, GEMINI_TEXT, { systemInstruction: { parts: [{ text: request.system }] }, contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: 64000 } }, signal, host);
    const [found] = answer.candidates;
    if (!found?.content) throw new AiError('refused', found?.finishReason);
    if (found.finishReason && found.finishReason !== 'STOP') throw new AiError(found.finishReason === 'MAX_TOKENS' ? 'invalid' : 'refused', found.finishReason);
    const u = answer.usageMetadata;
    const cached = u?.cachedContentTokenCount ?? 0;
    return {
      data: readAnswer(found.content.parts.filter((p) => !p.thought).map((p) => p.text ?? '').join(''), request.schema),
      usage: { model: GEMINI_TEXT, input: (u?.promptTokenCount ?? 0) - cached, cached, output: (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0), cost: null },
    };
  }
  return {
    parallel: 1,
    slidesAtOnce: 8,
    canReview: true,
    ask: (request, signal) => twice(() => askOnce(request, signal)),
    async check() {
      const response = await fetch(`${host}/v1beta/models/${GEMINI_TEXT}`, { headers: { 'x-goog-api-key': apiKey } }).catch((error: Error) => { throw new AiError('offline', error.message); });
      if (!response.ok) throw new AiError(response.status >= 500 ? 'busy' : 'key');
    },
  };
}
