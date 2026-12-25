import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { announce, findRunning, foldersIn, freePort, homeFolder, loadSettings } from '../src/index.ts';

const fresh = () => foldersIn(mkdtempSync(path.join(tmpdir(), 'fahim-')));

test('data goes to the usual place on each system', () => {
  expect(homeFolder({ LOCALAPPDATA: 'C:\\Users\\ahmed\\AppData\\Local' }, 'win32')).toBe('C:\\Users\\ahmed\\AppData\\Local\\Fahim');
  expect(homeFolder({ LOCALAPPDATA: 'C:\\Users\\أحمد\\AppData\\Local', ProgramData: 'C:\\ProgramData' }, 'win32')).toBe('C:\\ProgramData\\Fahim');
  expect(homeFolder({}, 'linux', '/home/a')).toBe('/home/a/.local/share/fahim');
});
test('settings are made once, and a damaged file is never replaced', async () => {
  const folders = fresh();
  const first = await loadSettings(folders);
  expect(await loadSettings(folders)).toEqual(first);
  writeFileSync(folders.settings, '{');
  await expect(loadSettings(folders)).rejects.toThrow('damaged');
});
test('a running copy is found only while it answers', async () => {
  const folders = fresh();
  expect(await findRunning(folders)).toBeNull();
  const server = createServer((_q, s) => s.end('{"app":"fahim"}')).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await announce(folders, { api: url, ui: url });
  expect(await findRunning(folders)).toEqual({ api: url, ui: url });
  expect(await freePort((server.address() as AddressInfo).port)).not.toBe((server.address() as AddressInfo).port);
  await new Promise((r) => server.close(r));
  expect(await findRunning(folders)).toBeNull();
});
