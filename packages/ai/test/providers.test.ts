import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { z } from 'zod';
import { claude, claudeCost, gemini } from '../src/index.ts';

const schema = z.object({ word: z.string(), note: z.string().nullable() });
const request = { system: 'sys', context: 'lecture', prompt: [{ text: 'hi' }, { image: Buffer.from('img') }], schema };
type Reply = { status?: number; headers?: Record<string, string>; body: string };
let close = () => {};
afterEach(() => close());
/** A stand-in for the provider on this computer. No test talks to a real one. */
async function serve(...replies: Reply[]) {
  const seen: { url: string; headers: IncomingMessage['headers']; body: any }[] = [];
  const server = createServer((q, s) => {
    let body = '';
    q.on('data', (d: Buffer) => (body += d.toString()));
    q.on('end', () => {
      seen.push({ url: q.url ?? '', headers: q.headers, body: body ? JSON.parse(body) : null });
      const r = replies.length > 1 ? replies.shift() : replies[0];
      s.writeHead(r?.status ?? 200, r?.headers ?? { 'content-type': 'application/json' }).end(r?.body);
    });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  close = () => server.close();
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}
const stream = (text: string, stop = 'end_turn'): Reply => ({
  headers: { 'content-type': 'text/event-stream' },
  body: [
    { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, cache_creation_input_tokens: 1000, cache_read_input_tokens: 0, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 50 } },
    { type: 'message_stop' },
  ].map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''),
});
const googles = (text: string): Reply => ({ body: JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'thinking', thought: true }, { text }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }) });

test('Claude: the lecture is cached, the picture is sent, and the cost is counted', async () => {
  const { url, seen } = await serve(stream('{"word":"ok","note":null}'));
  const { data, usage } = await claude('key', 'claude-opus-5-6', url).ask(request);
  expect(data).toEqual({ word: 'ok', note: null });
  expect(usage.cost).toBeCloseTo((100 * 4 + 1000 * 5 + 50 * 20) / 1e6, 8);
  expect(seen[0]?.body.system[1].cache_control).toEqual({ type: 'ephemeral' });
  expect(seen[0]?.body.messages[0].content[1].source.data).toBe(Buffer.from('img').toString('base64'));
  expect(seen[0]?.body.output_config.format.type).toBe('json_schema');
});
test('Claude: an answer in the wrong shape is asked for once more, then refused', async () => {
  const good = await serve(stream('{"word":'), stream('{"word":"second","note":null}'));
  expect((await claude('key', 'claude-opus-5-6', good.url).ask(request)).data.word).toBe('second');
  close();
  const bad = await serve(stream('{}'));
  await expect(claude('key', 'claude-opus-5-6', bad.url).ask(request)).rejects.toMatchObject({ problem: 'invalid' });
  expect(bad.seen).toHaveLength(2);
});
test('Claude: each failure says what it is', async () => {
  const failure = (status: number, message: string): Reply => ({ status, body: JSON.stringify({ type: 'error', error: { type: 'x', message } }) });
  for (const [reply, problem] of [[failure(401, 'invalid x-api-key'), 'key'], [failure(400, 'Your credit balance is too low'), 'credit'], [stream('', 'refusal'), 'refused']] as const) {
    const { url } = await serve(reply);
    await expect(claude('key', 'claude-sonnet-5-6', url).ask(request)).rejects.toMatchObject({ problem });
    close();
  }
});
test('Gemini: waits when told to, and leaves its thinking out', async () => {
  const wait: Reply = { status: 429, body: JSON.stringify({ error: { message: 'slow down', details: [{ retryDelay: '0.01s' }] } }) };
  const { url, seen } = await serve(wait, googles('{"word":"ok","note":null}'));
  const { data, usage } = await gemini('secret', url).ask(request);
  expect([data.word, usage.cost, seen.length]).toEqual(['ok', null, 2]);
  expect(seen[0]?.headers['x-goog-api-key']).toBe('secret');
  expect(seen[0]?.url).not.toContain('secret');
  expect(seen[0]?.body.generationConfig.responseJsonSchema).not.toHaveProperty('$schema');
});
test('Gemini: a wrong key and a finished allowance are different', async () => {
  const wrong = await serve({ status: 400, body: JSON.stringify({ error: { message: 'API key not valid' } }) });
  await expect(gemini('k', wrong.url).ask(request)).rejects.toMatchObject({ problem: 'key' });
  close();
  const finished = await serve({ status: 429, body: JSON.stringify({ error: { message: 'quota', details: [{ retryDelay: '40000s' }] } }) });
  await expect(gemini('k', finished.url).ask(request)).rejects.toMatchObject({ problem: 'credit' });
});
test('prices follow the model', () => expect(claudeCost('claude-sonnet-5-6', { input: 1e6, output: 1e6 })).toBe(12));
