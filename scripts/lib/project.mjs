// Helpers shared by the project commands. Built-in Node modules only: setup runs before anything else is known to work.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import net from 'node:net';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const ok = (text) => console.log(`  ✔ ${text}`);
export const bad = (text, fix) => console.log(`  ✘ ${text}\n      ${fix}`);

/** Runs a program and returns its output, or null when it is missing or fails. */
export function output(command, args) {
  const run = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', timeout: 20000, windowsHide: true });
  return run.status === 0 ? run.stdout.trim() : null;
}

/** PostgreSQL on Windows needs three Microsoft files that most computers have, but not all. */
export const missingWindowsRuntime = () =>
  process.platform === 'win32' && ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll'].some((file) => !existsSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', file)));

export const nodeIsNew = (version = process.versions.node) => {
  const [major, minor] = version.split('.').map(Number);
  return major > 22 || (major === 22 && minor >= 22);
};
/** Packages the project asks for that are not installed, which happens after an update until npm install runs. */
export function missingPackages(root = ROOT) {
  const parents = ['apps', 'packages'].flatMap((dir) => readdirSync(path.join(root, dir)).map((name) => path.join(root, dir, name)));
  const wanted = [root, ...parents].flatMap((dir) => {
    const { dependencies, devDependencies } = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
    return Object.keys({ ...dependencies, ...devDependencies }).filter((name) => ![root, dir].some((d) => existsSync(path.join(d, 'node_modules', name))));
  });
  return [...new Set(wanted)];
}
export const portIsFree = (port) =>
  new Promise((resolve) => {
    const probe = net.createServer().once('error', () => resolve(false));
    probe.listen(Number(port), '127.0.0.1', () => probe.close(() => resolve(true)));
  });

/** This computer's addresses on the home network, without the virtual ones Docker and WSL add. */
export const homeAddresses = (all = networkInterfaces()) =>
  Object.entries(all)
    .filter(([name]) => !/vethernet|wsl|docker|virtualbox|vmware|^br-|^veth|loopback/i.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
    .map((a) => a.address);
