import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { expect, test } from 'vitest';
import { folderStorage } from '../src/index.ts';

test('files are saved, read and removed by folder', async () => {
  const storage = folderStorage(mkdtempSync(path.join(tmpdir(), 'fahim-files-')));
  await storage.save('a/pages/1.webp', Buffer.from('x'));
  await storage.save('b/1.webp', Buffer.from('y'));
  expect(await text(storage.read('a/pages/1.webp'))).toBe('x');
  await storage.remove('a');
  expect([await storage.has('a/pages/1.webp'), await storage.has('b/1.webp')]).toEqual([false, true]);
});
test('a key cannot leave the folder', () => {
  const storage = folderStorage('/data');
  for (const key of ['../x', 'a/../../x', '/etc/passwd', 'a\\..\\b', '', 'a//b']) expect(() => storage.localPath(key)).toThrow('Bad storage key');
});
