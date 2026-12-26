import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { rename, rm, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as wait } from 'node:timers/promises';
import type { RemoteFile } from './catalog.ts';

const sizeOf = (file: string) => stat(file).then((s) => s.size, () => 0);
export class Damaged extends Error {}

/**
 * Downloads a large file and goes on from where it stopped, even after the app was closed. The file gets its real name
 * only once its fingerprint is right, so a half or broken model is never used.
 */
export async function download(file: RemoteFile, target: string, signal: AbortSignal, tries = 8): Promise<void> {
  if ((await sizeOf(target)) === file.size) return;
  const part = `${target}.part`;
  for (let failed = 0; (await sizeOf(part)) < file.size; ) {
    const from = await sizeOf(part);
    try {
      const response = await fetch(file.url, { headers: from ? { range: `bytes=${from}-` } : {}, signal });
      if (!response.ok || !response.body) throw new Error(`the server answered ${response.status}`);
      const appends = response.status === 206;
      await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream), createWriteStream(part, { flags: appends ? 'a' : 'w' }), { signal });
    } catch (error) {
      signal.throwIfAborted();
      if ((error as NodeJS.ErrnoException).code === 'ENOSPC') throw error;
      failed = (await sizeOf(part)) > from ? 1 : failed + 1; // any progress means the connection works again
      if (failed >= tries) throw error;
      await wait(Math.min(30_000, 1000 * 2 ** failed), undefined, { signal });
    }
  }
  const hash = createHash('sha256');
  await pipeline(createReadStream(part, { highWaterMark: 4 << 20 }), hash, { signal });
  if (hash.digest('hex') !== file.sha256) {
    await rm(part, { force: true });
    throw new Damaged(file.name);
  }
  await rename(part, target);
}
