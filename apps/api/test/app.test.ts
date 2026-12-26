import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { ErrorResponse, HealthResponse } from '@fahim/contracts';
import { buildApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';

const database = (up: boolean) => ({ isUp: async () => up});
const health = { url: '/api/v1/health', headers: { host: 'localhost:4000' } };

test('health is ok while the database answers', async () => {
  const res = await buildApp({ database: database(true) }).inject(health);
  expect(res.statusCode).toBe(200);
  expect(HealthResponse.parse(res.json())).toEqual({ app: 'fahim', status: 'ok', database: 'up' });
});
test('health says so when the database is down', async () => {
  const res = await buildApp({ database: database(false) }).inject(health);
  expect(res.statusCode).toBe(503);
  expect(HealthResponse.parse(res.json()).database).toBe('down');
});
test('an unknown address answers in the shared error shape', async () => {
  const res = await buildApp({ database: database(true) }).inject({ ...health, url: '/api/v1/nothing' });
  expect(res.statusCode).toBe(404);
  expect(ErrorResponse.parse(res.json()).error.code).toBe('not_found');
});
test('an unexpected failure does not leak its details', async () => {
  const app = buildApp({ database: { isUp: () => Promise.reject(new Error('secret detail'))} });
  const res = await app.inject(health);
  expect(res.statusCode).toBe(500);
  expect(res.body).not.toContain('secret detail');
});
test('other web sites cannot reach the API', async () => {
  const app = buildApp({ database: database(true), allowedHosts: ['192.168.1.7:5173'] });
  const ask = async (headers: Record<string, string>) => (await app.inject({ url: health.url, headers })).statusCode;
  expect(await ask({ host: 'localhost:4000', origin: 'https://evil.example' })).toBe(403);
  expect(await ask({ host: 'localhost:4000', origin: 'null' })).toBe(403);
  expect(await ask({ host: 'evil.example:4000' })).toBe(403); // a name that points at this computer
  expect(await ask({ host: 'localhost:4000', origin: 'http://localhost:4000' })).toBe(200);
  expect(await ask({ host: '127.0.0.1:4000', origin: 'http://192.168.1.7:5173' })).toBe(200);
});
test('the built web app is served, and its own addresses open it', async () => {
  const webFolder = mkdtempSync(path.join(tmpdir(), 'fahim-web-'));
  writeFileSync(path.join(webFolder, 'index.html'), '<title>web</title>');
  const app = buildApp({ database: database(true), webFolder });
  const get = (url: string) => app.inject({ url, headers: { host: 'localhost:4000' } });
  const page = await get('/lectures/sample');
  expect(page.body).toContain('web');
  expect(page.headers['content-security-policy']).toContain("default-src 'self'");
  expect((await get('/assets/missing.js')).statusCode).toBe(404);
  expect((await get('/api/v1/nothing')).statusCode).toBe(404);
});
test('settings are checked, and a bad value is named but not printed', () => {
  const env = { DATABASE_URL: 'postgresql://u:secret@127.0.0.1:5433/d', API_PORT: '4000', FILES_FOLDER: '/files', AI_SETTINGS: '/ai.json', LOCAL_AI: '/ai', LOGS_FOLDER: '/logs', ALLOWED_HOSTS: 'localhost:5173' };
  expect(readConfig(env)).toMatchObject({ port: 4000, allowedHosts: ['localhost:5173'] });
  expect(() => readConfig({ ...env, DATABASE_URL: 'secret' })).toThrow(/DATABASE_URL$/);
});
