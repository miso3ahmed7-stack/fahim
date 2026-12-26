import { once } from 'node:events';
import net from 'node:net';
import { expect, test } from 'vitest';
import { buildApp } from '../src/app.ts';

// The window's browser opens spare connections and may never use them. Waiting for one would leave the database running.
test('closing does not wait for a connection that never asked for anything', async () => {
  const app = buildApp({ database: { check: async () => {} } as never });
  const url = new URL(await app.listen({ host: '127.0.0.1', port: 0 }));
  const spare = net.connect(Number(url.port), url.hostname).on('error', () => {});
  await once(spare, 'connect');
  await fetch(`${url.origin}/api/v1/health`);
  const started = Date.now();
  const closed = app.close().then(() => true);
  const inTime = await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 3000, false))]);
  spare.destroy();
  await closed;
  expect({ inTime, quick: Date.now() - started < 3000 }).toEqual({ inTime: true, quick: true });
});
