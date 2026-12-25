// Installs the Windows installer on this computer, then opens and closes Fahim twice, the way a student would.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = path.join(here, 'test-results');
const program = path.join(process.env.LOCALAPPDATA, 'Programs', 'fahim-desktop', 'Fahim.exe');
const data = path.join(process.env.LOCALAPPDATA, 'Fahim');
const DEBUG = 'http://127.0.0.1:9333';
mkdirSync(results, { recursive: true });

/** Asks again until there is an answer, because every part takes its own time to start or stop. */
async function until(what, seconds, ask) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(500)) {
    const answer = await Promise.resolve().then(ask).catch(() => null);
    if (answer) return answer;
  }
  throw new Error(`Waited ${seconds} seconds for: ${what}`);
}

/** Sends one command to the window over Chromium's debugging port. */
function command(address, method, params = {}) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(address);
    socket.onerror = () => reject(new Error(`${method} failed`));
    socket.onopen = () => socket.send(JSON.stringify({ id: 1, method, params }));
    socket.onmessage = (event) => {
      const answer = JSON.parse(event.data);
      if (answer.id !== 1) return;
      socket.close();
      resolve(answer.result);
    };
  });
}

async function openAndClose(round) {
  const started = Date.now();
  const app = spawn(program, ['--remote-debugging-port=9333'], { stdio: 'ignore' });
  const page = await until('the Fahim window', 120, async () => (await (await fetch(`${DEBUG}/json`)).json()).find((p) => p.type === 'page' && p.url.startsWith('http://localhost')));
  const text = await until('the home page', 20, async () => (await command(page.webSocketDebuggerUrl, 'Runtime.evaluate', { expression: "document.querySelector('main')?.innerText" })).result.value);
  console.log(`Round ${round}: open after ${Math.round((Date.now() - started) / 1000)} seconds, ${text.length} letters on the page`);
  const health = await (await fetch(`${new URL(page.url).origin}/api/v1/health`)).json();
  assert.equal(health.database, 'up');
  const { data: picture } = await command(page.webSocketDebuggerUrl, 'Page.captureScreenshot');
  writeFileSync(path.join(results, `window-${round}.png`), Buffer.from(picture, 'base64'));

  const closed = new Promise((resolve) => app.once('exit', resolve));
  execFileSync('taskkill', ['/PID', String(app.pid)]); // the same as pressing X
  await Promise.race([closed, wait(30_000).then(() => Promise.reject(new Error('Fahim did not close')))]);
  assert(!existsSync(path.join(data, 'database', 'postmaster.pid')), 'the database was left running');
}

try {
  const installer = readdirSync(path.join(here, 'dist')).find((name) => /^Fahim-Setup-.*\.exe$/.test(name));
  execFileSync(path.join(here, 'dist', installer), ['/S'], { timeout: 180_000 });
  assert(existsSync(program), 'the program was not installed');
  await openAndClose(1); // creates the database
  await openAndClose(2); // finds it again
  console.log('Installed, opened and closed twice.');
} finally {
  if (existsSync(path.join(data, 'logs'))) cpSync(path.join(data, 'logs'), path.join(results, 'logs'), { recursive: true });
}
