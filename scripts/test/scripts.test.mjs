import { expect, test } from 'vitest';
import { homeAddresses, missingPackages, nodeIsNew } from '../lib/project.mjs';
import { problems } from '../lib/secrets.mjs';

// Built from pieces so this file does not trip the check itself.
const claudeKey = ['sk', 'ant', 'api03', 'a'.repeat(40)].join('-');

test('secrets and personal files are stopped', () => {
  expect(problems('src/a.ts', `const k = "${claudeKey}"`)).not.toEqual([]);
  expect(problems('a.txt', 'DB_PASS' + 'WORD=' + 'f'.repeat(24))).not.toEqual([]);
  expect(problems('fahim/.env', '')).not.toEqual([]);
  expect(problems('fahim/.env.local', '')).not.toEqual([]);
  expect(problems('fahim/data/x.json', '{}')).not.toEqual([]);
  expect(problems('fahim/docs/Lecture 1.pdf', '')).not.toEqual([]);
});
test('ordinary files pass', () => {
  expect(problems('fahim/.env.example', 'POSTGRES_PASSWORD=\nPOSTGRES_PORT=5433')).toEqual([]);
  expect(problems('fahim/apps/api/src/config.ts', 'POSTGRES_PASSWORD: z.string().min(16),')).toEqual([]);
});
test('every package the project asks for is installed', () => {
  expect(missingPackages()).toEqual([]);
});
test('Node versions are compared as numbers', () => {
  expect(['22.21.9', '20.99.0', '22.22.0', '24.0.0', '26.1.0'].map(nodeIsNew)).toEqual([false, false, true, true, true]);
});
test('the phone link uses the Wi-Fi address, not a virtual one', () => {
  const v4 = (address, internal = false) => [{ family: 'IPv4', address, internal }];
  expect(homeAddresses({ 'Wi-Fi': v4('192.168.1.7'), 'vEthernet (WSL)': v4('172.20.0.1'), lo: v4('127.0.0.1', true), Hotspot: v4('8.8.8.8') })).toEqual(['192.168.1.7']);
});
