import { createReadStream, createWriteStream } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/** Where uploaded files and page pictures live. A cloud store can take the place of the folder later. */
export interface Storage {
  save(key: string, content: Buffer | Readable): Promise<void>;
  has(key: string): Promise<boolean>;
  read(key: string): Readable;
  /** A real file on this computer, for tools that cannot read a stream. */
  localPath(key: string): string;
  /** Deletes everything under one folder. */
  remove(folder: string): Promise<void>;
}

export function folderStorage(root: string): Storage {
  const localPath = (key: string) => {
    // Keys are made by the server. This check stays here so that no later mistake can reach outside the folder.
    if (!/^[\w-]+(\/[\w-]+)*(\.\w+)?$/.test(key)) throw new Error('Bad storage key');
    return path.join(root, ...key.split('/'));
  };
  return {
    async save(key, content) {
      const file = localPath(key);
      await mkdir(path.dirname(file), { recursive: true });
      await (Buffer.isBuffer(content) ? writeFile(file, content) : pipeline(content, createWriteStream(file)));
    },
    has: (key) => access(localPath(key)).then(() => true, () => false),
    read: (key) => createReadStream(localPath(key)),
    localPath,
    remove: (folder) => rm(localPath(folder), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }), // Windows can hold a file for a moment
  };
}
