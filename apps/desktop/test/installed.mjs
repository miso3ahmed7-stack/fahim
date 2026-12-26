// Installs the Windows installer on this computer, uploads two lectures, downloads a real but small model, lets it explain
// one of them, closes Fahim, and finds everything again. Nothing here stands in for the AI.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { writePdf, writePptx } from '../../../packages/ingestion/test/samples.ts';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = path.join(here, 'test-results');
const program = path.join(process.env.LOCALAPPDATA, 'Programs', 'fahim-desktop', 'Fahim.exe');
const data = path.join(process.env.LOCALAPPDATA, 'Fahim');
const DEBUG = 'http://127.0.0.1:9333';
/** The smallest model of the same family, and the engine for computers without a graphics card. */
const LLAMA = { url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13718/llama-b13718-bin-win-cpu-x64.zip', name: 'llama-cpu.zip', size: 27791604, sha256: 'ca89c205048e38ec40f2408b8b9d1b5092db20c12e1ad4c71596c2c6f96a5c78' };
const GEMMA = 'https://huggingface.co/unsloth/gemma-4-E2B-it-qat-GGUF/resolve/66a399f68ddd113b06dff02fca9523e55465d11d/';
const SMALL = {
  engine: { version: 'b13718', gpu: [LLAMA], cpu: [LLAMA] },
  model: {
    id: 'gemma-4-e2b-qat-q4',
    name: 'Gemma 4 E2B',
    weights: { url: `${GEMMA}gemma-4-E2B-it-qat-UD-Q4_K_XL.gguf`, name: 'model.gguf', size: 2620370976, sha256: 'e531007218dfab990486a5de7676a6932d6ea8dea233d1f698d7c21cf8a16889' },
    vision: { url: `${GEMMA}mmproj-BF16.gguf`, name: 'vision.gguf', size: 986833728, sha256: '38b33846f56426cd650e0e574d78de125abdfcedf35c0d7f6929f6ffe26efe02' },
  },
};
const JSON_BODY = { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } };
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

/** Uploads a lecture and waits until it is read. */
async function upload(api, name) {
  const form = new FormData();
  form.set('subject', 'Women Health');
  form.append('files', new Blob([readFileSync(path.join(results, name))]), name);
  const sent = await fetch(`${api}/lectures`, { method: 'POST', body: form });
  assert.equal(sent.status, 201, await sent.clone().text());
  const { lecture } = await sent.json();
  const done = await until(`reading ${name}`, 200, async () => { const l = await (await fetch(`${api}/lectures/${lecture.id}/status`)).json(); return l.status === 'reading' ? null : l; });
  assert.equal(done.status, 'ready', JSON.stringify(done));
  return (await fetch(`${api}/lectures/${lecture.id}`)).json();
}

async function openAndClose(round, use) {
  const started = Date.now();
  const app = spawn(program, ['--remote-debugging-port=9333'], { stdio: 'ignore', env: { ...process.env, FAHIM_AI_CATALOG: path.join(results, 'small-model.json') } });
  const page = await until('the Fahim window', 120, async () => (await (await fetch(`${DEBUG}/json`)).json()).find((p) => p.type === 'page' && p.url.startsWith('http://localhost')));
  const text = await until('the home page', 20, async () => (await command(page.webSocketDebuggerUrl, 'Runtime.evaluate', { expression: "document.querySelector('main')?.innerText" })).result.value);
  console.log(`Round ${round}: open after ${Math.round((Date.now() - started) / 1000)} seconds, ${text.length} letters on the page`);
  const health = await (await fetch(`${new URL(page.url).origin}/api/v1/health`)).json();
  assert.equal(health.database, 'up');
  const lectureId = await use(`${new URL(page.url).origin}/api/v1`);
  await command(page.webSocketDebuggerUrl, 'Page.navigate', { url: `${new URL(page.url).origin}/lectures/${lectureId}/pages` });
  await until('the lecture on the screen', 20, async () => (await command(page.webSocketDebuggerUrl, 'Runtime.evaluate', { expression: "document.querySelector('main')?.innerText.includes('Leakage on effort') && [...document.images][0]?.naturalWidth > 0" })).result.value);
  const { data: picture } = await command(page.webSocketDebuggerUrl, 'Page.captureScreenshot');
  writeFileSync(path.join(results, `window-${round}.png`), Buffer.from(picture, 'base64'));

  const closed = new Promise((resolve) => app.once('exit', resolve));
  execFileSync('taskkill', ['/PID', String(app.pid)]); // the same as pressing X
  await Promise.race([closed, wait(30_000).then(() => Promise.reject(new Error('Fahim did not close')))]);
  assert(!existsSync(path.join(data, 'database', 'postmaster.pid')), 'the database was left running');
  assert(!execFileSync('tasklist', { encoding: 'utf8' }).includes('llama-server.exe'), 'the model was left running');
}

try {
  const installer = readdirSync(path.join(here, 'dist')).find((name) => /^Fahim-Setup-.*\.exe$/.test(name));
  execFileSync(path.join(here, 'dist', installer), ['/S'], { timeout: 180_000 });
  assert(existsSync(program), 'the program was not installed');
  writeFileSync(path.join(results, 'small-model.json'), JSON.stringify(SMALL));
  writePdf(path.join(results, 'lecture.pdf'), [['Stress incontinence', 'Leakage on effort'], ['Treatment', 'Pelvic floor training']]);
  writePptx(path.join(results, 'lecture.pptx'), [{ text: ['Causes', 'ضعف عضلات قاع الحوض'], notes: ['ركزوا على دي'] }]);
  let saved;
  await openAndClose(1, async (api) => {
    const pdf = await upload(api, 'lecture.pdf');
    assert.deepEqual(pdf.units.map((u) => [u.lines.length, u.picture?.width]), [[2, 1600], [2, 1600]]);
    const slides = await upload(api, 'lecture.pptx'); // without Office on the computer, only the text
    assert.deepEqual(slides.units[0].lines.map((l) => l.text), ['Causes', 'ضعف عضلات قاع الحوض', 'ركزوا على دي']);
    console.log(`Slide picture without Office: ${JSON.stringify(slides.units[0].picture)}`);
    await fetch(`${api}/local-ai/download`, JSON_BODY);
    const got = await until('the model', 900, async () => { const s = await (await fetch(`${api}/local-ai`)).json(); return s.state === 'downloading' ? null : s; });
    assert.equal(got.state, 'ready', JSON.stringify(got));
    console.log('The model is here:', got.model);
    await fetch(`${api}/lectures/${pdf.id}/analysis`, JSON_BODY);
    const study = await until('the analysis', 1500, async () => { const s = await (await fetch(`${api}/lectures/${pdf.id}/study`)).json(); return s.runs[0]?.status === 'running' ? null : s; });
    writeFileSync(path.join(results, 'study.json'), JSON.stringify(study, null, 2));
    assert.equal(study.runs[0].status, 'done', JSON.stringify(study.runs[0]));
    assert(study.sections.length > 0 && study.sections.every((s) => s.explained && s.points.length > 0));
    console.log(`Explained ${study.sections.length} parts, ${study.sections.flatMap((s) => s.points).length} points, at ${(await (await fetch(`${api}/local-ai`)).json()).speed.toFixed(1)} tokens a second`);
    return (saved = pdf.id);
  });
  await openAndClose(2, async (api) => {
    assert.equal((await (await fetch(`${api}/lectures`)).json()).length, 2);
    assert((await (await fetch(`${api}/lectures/${saved}/study`)).json()).sections[0].explained);
    return saved;
  });
  console.log('Installed, read two lectures, explained one with a local model, and found everything again.');
} finally {
  if (existsSync(path.join(data, 'logs'))) cpSync(path.join(data, 'logs'), path.join(results, 'logs'), { recursive: true });
}
