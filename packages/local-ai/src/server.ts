import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import net from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import { AiError, readAnswer, twice, type Ai, type AiRequest, type Usage } from '@fahim/ai';

/** Room for a long lecture's text and a long answer about it. */
const CONTEXT = 49_152;
const IDLE_SECONDS = 600; // gives the graphics card back to the student's other programs
const START_LIMIT = 900_000; // an old hard disk needs minutes to read 15 GB, and only for the first question
const THINKING = { low: 0, medium: 0, high: 3000 };

export interface ServerFiles { program: string; weights: string; vision: string; log: string }
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = net.createServer().once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const { port } = probe.address() as net.AddressInfo; probe.close(() => resolve(port)); });
  });

/** Runs llama.cpp beside Fahim, on this computer only, and speaks to it. Starts with the first question and closes with the app. */
export function modelServer(files: () => ServerFiles, name: string) {
  let running: Promise<{ child: ChildProcess; port: number; key: string }> | null = null;
  let child: ChildProcess | null = null;
  let speed = 0;

  async function start() {
    const { program, weights, vision, log } = files();
    const port = await freePort();
    const key = randomBytes(24).toString('hex');
    // How much of the model fits on the graphics card is worked out by llama.cpp from the free memory, each time it starts.
    const args = ['--model', weights, '--mmproj', vision, '--host', '127.0.0.1', '--port', String(port), '--ctx-size', String(CONTEXT), '--parallel', '1', '--fit', 'on', '--flash-attn', 'on', '--cache-type-k', 'q8_0', '--cache-type-v', 'q8_0', '--image-min-tokens', '280', '--image-max-tokens', '560', '--sleep-idle-seconds', String(IDLE_SECONDS), '--cache-ram', '2048', '--ctx-checkpoints', '8', '--checkpoint-min-step', '2048', '--no-ui', '--no-slots', '--offline', '--log-file', log];
    // The key travels as a setting, so other programs cannot read it from the command line.
    const started = spawn(program, args, { stdio: 'ignore', windowsHide: true, env: { ...process.env, LLAMA_API_KEY: key } });
    child = started;
    let ended: string | null = null;
    started.once('error', (error) => (ended = error.message));
    started.once('exit', (code) => {
      ended ??= `llama.cpp ended with ${code}`;
      if (child === started) { child = null; running = null; }
    });
    for (const end = Date.now() + START_LIMIT; Date.now() < end; await wait(500)) {
      if (ended) throw new AiError('local', ended);
      if (await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.ok, () => false)) return { child: started, port, key };
    }
    started.kill();
    throw new AiError('local', 'llama.cpp did not get ready in time');
  }
  const ready = () => (running ??= start().catch((error: Error) => { running = null; throw error; }));

  /** Reads the answer as it is written. A plain request would be cut off, because one answer can take many minutes. */
  async function talk(body: object, signal?: AbortSignal) {
    const { port, key } = await ready();
    return new Promise<{ text: string; stop: string; usage: Usage }>((resolve, reject) => {
      const call = httpRequest({ host: '127.0.0.1', port, path: '/v1/chat/completions', method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, ...(signal ? { signal } : {}) }, (response) => {
        let left = '';
        let text = '';
        let stop = '';
        let raw = '';
        let usage: Usage = { model: name, input: 0, cached: 0, output: 0, cost: 0 };
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => {
          if (response.statusCode !== 200) return void (raw += chunk);
          const lines = (left + chunk).split('\n');
          left = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.startsWith('data: {')) continue;
            const event = Event.parse(JSON.parse(line.slice(6)));
            if (event.error) return void reject(new AiError('local', event.error.message));
            const [choice] = event.choices;
            text += choice?.delta?.content ?? '';
            stop = choice?.finish_reason ?? stop;
            if (event.timings) {
              const t = event.timings;
              usage = { model: name, input: t.prompt_n, cached: t.cache_n, output: t.predicted_n, cost: 0 };
              if (t.predicted_n > 50) speed = t.predicted_per_second;
            }
          }
        });
        response.on('end', () => (response.statusCode === 200 ? resolve({ text, stop, usage }) : reject(new AiError('local', `llama.cpp answered ${response.statusCode}: ${raw.slice(0, 300)}`))));
        response.on('error', reject);
      });
      call.on('error', (error) => reject(signal?.aborted ? error : new AiError('local', error.message)));
      call.end(JSON.stringify(body));
    });
  }

  async function askOnce<T>(request: AiRequest<T>, signal?: AbortSignal) {
    const schema = z.toJSONSchema(request.schema);
    delete schema.$schema;
    const thinking = THINKING[request.effort ?? 'medium'];
    const content = [
      ...(request.context ? [{ type: 'text', text: request.context }] : []),
      ...request.prompt.map((p) => ('text' in p ? { type: 'text', text: p.text } : { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${p.image.toString('base64')}` } })),
    ];
    const answer = await talk(
      {
        messages: [{ role: 'system', content: request.system }, { role: 'user', content }],
        stream: true,
        max_tokens: 16_000,
        temperature: 0.6,
        top_p: 0.95,
        top_k: 64,
        cache_prompt: true,
        chat_template_kwargs: { enable_thinking: thinking > 0 },
        ...(thinking ? { thinking_budget_tokens: thinking } : {}),
        response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
      },
      signal,
    );
    if (answer.stop === 'length') throw new AiError('invalid', 'the answer was too long');
    return { data: readAnswer(answer.text, request.schema), usage: answer.usage };
  }

  // Gemma 4 26B was given its own draft with a wrong word in it, four different ways, and approved it every time (2026-12-26).
  const ai: Ai = { parallel: 1, slidesAtOnce: 4, canReview: false, ask: (request, signal) => twice(() => askOnce(request, signal)) };
  return {
    ai,
    /** Words a second in the last long answer. Zero before the first one. */
    speed: () => speed,
    isRunning: () => child !== null,
    async stop() {
      const old = child;
      running = null;
      if (!old) return;
      const gone = new Promise((resolve) => old.once('exit', resolve));
      old.kill();
      await Promise.race([gone, wait(5000)]);
    },
  };
}
const Event = z.object({
  choices: z.array(z.object({ delta: z.object({ content: z.string().nullish() }).optional(), finish_reason: z.string().nullish() })).default([]),
  timings: z.object({ prompt_n: z.number(), cache_n: z.number().default(0), predicted_n: z.number(), predicted_per_second: z.number() }).optional(),
  error: z.object({ message: z.string() }).optional(),
});
