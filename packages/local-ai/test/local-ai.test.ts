import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { loadCatalog } from '../src/catalog.ts';
import { readGpu } from '../src/computer.ts';
import { Damaged, download } from '../src/download.ts';

const folder = mkdtempSync(path.join(tmpdir(), 'fahim-model-'));
const content = Buffer.from(Array.from({ length: 50_000 }, (_, i) => i % 251));
const sha256 = createHash('sha256').update(content).digest('hex');
let close = () => {};
afterEach(() => close());

/** A file server that hangs up after `cutAfter` bytes, a few times, as a weak connection does. */
async function serve(cuts: number, cutAfter = 20_000) {
  const starts: number[] = [];
  const server = createServer((q, s) => {
    const from = Number(q.headers.range?.match(/bytes=(\d+)-/)?.[1] ?? 0);
    starts.push(from);
    s.writeHead(from ? 206 : 200, { 'content-length': content.length - from });
    if (cuts-- > 0) s.write(content.subarray(from, from + cutAfter), () => setTimeout(() => s.destroy(), 20));
    else s.end(content.subarray(from));
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  close = () => server.close();
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`, starts };
}
const never = new AbortController().signal;

test('a download that keeps breaking goes on from where it stopped', async () => {
  const { url, starts } = await serve(2);
  const target = path.join(folder, 'a');
  await download({ url, name: 'a', size: content.length, sha256 }, target, never);
  expect(readFileSync(target).equals(content)).toBe(true);
  expect(starts[0]).toBe(0);
  expect(starts.length).toBe(3);
  expect(starts[1]).toBeGreaterThan(0);
}, 20_000);
test('it also goes on after the app was closed', async () => {
  const { url, starts } = await serve(0);
  writeFileSync(path.join(folder, 'b.part'), content.subarray(0, 30_000));
  await download({ url, name: 'b', size: content.length, sha256 }, path.join(folder, 'b'), never);
  expect(starts).toEqual([30_000]);
  expect(readFileSync(path.join(folder, 'b')).equals(content)).toBe(true);
});
test('a file with the wrong content is never used', async () => {
  const { url } = await serve(0);
  await expect(download({ url, name: 'c', size: content.length, sha256: '0'.repeat(64) }, path.join(folder, 'c'), never)).rejects.toThrow(Damaged);
  expect(() => readFileSync(path.join(folder, 'c'))).toThrow();
});
test('the graphics card is read, the larger of two is used, and an old driver is noticed', () => {
  expect(readGpu('NVIDIA GeForce RTX 2060, 12288, 572.16\r\n')).toEqual({ name: 'NVIDIA GeForce RTX 2060', vramGb: 12, driverOk: true });
  expect(readGpu('A, 4096, 572.16\nB, 8192, 471.11')).toEqual({ name: 'B', vramGb: 8, driverOk: false });
  expect(readGpu('No devices were found')).toBeNull();
});
test('the shipped catalog names exact versions from known places', () => {
  const { engine, model } = loadCatalog('');
  for (const file of [...engine.gpu, ...engine.cpu, model.weights, model.vision]) expect(file.url).toMatch(/^https:\/\/(github\.com\/ggml-org\/llama\.cpp\/releases\/download\/b\d+|huggingface\.co\/unsloth\/[\w.-]+\/resolve\/[0-9a-f]{40})\//);
});
