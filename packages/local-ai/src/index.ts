import { chmod, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Ai } from '@fahim/ai';
import { loadCatalog, type Catalog, type RemoteFile } from './catalog.ts';
import { lookAtComputer, output, type Computer } from './computer.ts';
import { Damaged, download } from './download.ts';
import { modelServer } from './server.ts';

export type { Catalog } from './catalog.ts';
export type { Computer, Gpu } from './computer.ts';
export type InstallProblem = 'offline' | 'space' | 'damaged' | 'driver' | 'internal';
export interface LocalAiStatus {
  state: 'missing' | 'downloading' | 'ready';
  model: string;
  /** Bytes, over everything that has to be downloaded. */
  done: number;
  total: number;
  problem: InstallProblem | null;
  computer: Computer;
  /** Words a second in the last answer. */
  speed: number;
}
const ROOM_TO_SPARE = 3 * 2 ** 30; // unpacking needs space too, and a full disk breaks Windows

/** Fahim's own AI: gets the model once, keeps it in the app's folder, and answers without the internet from then on. */
export function localAi(folder: string, logs: string, catalog: Catalog = loadCatalog()) {
  const { engine, model } = catalog;
  const modelFolder = path.join(folder, model.id);
  const program = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
  let problem: InstallProblem | null = null;
  let abort: AbortController | null = null;
  let working: Promise<void> = Promise.resolve();
  let looked: Computer | null = null;

  const engineFolder = (gpu: boolean) => path.join(folder, `llama-${engine.version}-${gpu ? 'gpu' : 'cpu'}`);
  const engineFiles = (gpu: boolean) => (gpu ? engine.gpu : engine.cpu);
  const usesGpu = (computer: Computer) => computer.gpu !== null;
  /** Written last, so its presence means that everything before it is complete. */
  const isComplete = (where: string) => readFile(path.join(where, 'complete')).then(() => true, () => false);

  async function computer() {
    await mkdir(folder, { recursive: true });
    return (looked = await lookAtComputer(folder));
  }
  const server = modelServer(() => ({ program: path.join(engineFolder(usesGpu(looked ?? { gpu: null, ramGb: 0, freeBytes: 0 })), program), weights: path.join(modelFolder, model.weights.name), vision: path.join(modelFolder, model.vision.name), log: path.join(logs, 'local-ai.log') }), model.name);

  async function isReady() {
    const now = looked ?? (await computer());
    return (await isComplete(modelFolder)) && (await isComplete(engineFolder(usesGpu(now))));
  }
  const wanted = (now: Computer): { file: RemoteFile; where: string }[] => [...engineFiles(usesGpu(now)).map((file) => ({ file, where: engineFolder(usesGpu(now)) })), ...[model.vision, model.weights].map((file) => ({ file, where: modelFolder }))];

  /** Bytes that are already here, read from the disk, so they are right after a restart too. */
  async function haveOf({ file, where }: { file: RemoteFile; where: string }) {
    if (await isComplete(where)) return file.size;
    const size = (name: string) => stat(path.join(where, name)).then((s) => s.size, () => 0);
    return Math.min(file.size, (await size(file.name)) || (await size(`${file.name}.part`)));
  }
  const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);

  async function get(signal: AbortSignal) {
    const now = await computer();
    if (now.gpu && !now.gpu.driverOk) return void (problem = 'driver');
    const files = wanted(now);
    // The engine comes first: it is small, so a blocked download shows within a minute and not after 15 GB.
    for (const { file, where } of files) {
      if (await isComplete(where)) continue;
      const left = sum(await Promise.all(files.map(async (f) => f.file.size - (await haveOf(f)))));
      if ((await lookAtComputer(folder)).freeBytes < left + ROOM_TO_SPARE) return void (problem = 'space');
      await mkdir(where, { recursive: true });
      await download(file, path.join(where, file.name), signal);
    }
    const target = engineFolder(usesGpu(now));
    if (!(await isComplete(target))) {
      for (const file of engineFiles(usesGpu(now))) await unpack(path.join(target, file.name), target);
      if (process.platform !== 'win32') await chmod(path.join(target, program), 0o755);
      await writeFile(path.join(target, 'complete'), engine.version);
    }
    await writeFile(path.join(modelFolder, 'complete'), model.weights.sha256);
    // Files of an older version are only removed once the new one is complete.
    const keep = new Set([modelFolder, target]);
    for (const name of await readdir(folder)) if (!keep.has(path.join(folder, name))) await rm(path.join(folder, name), { recursive: true, force: true }).catch(() => {});
  }

  return {
    ai: {
      parallel: server.ai.parallel,
      slidesAtOnce: server.ai.slidesAtOnce,
      canReview: server.ai.canReview,
      ask: async (request, signal) => { looked ??= await computer(); return server.ai.ask(request, signal); },
    } satisfies Ai as Ai,
    isReady,
    async status(): Promise<LocalAiStatus> {
      const now = abort ? (looked ?? (await computer())) : await computer();
      const files = wanted(now);
      const total = sum(files.map((f) => f.file.size));
      const ready = await isReady();
      const done = sum(await Promise.all(files.map(haveOf)));
      return { state: abort ? 'downloading' : ready ? 'ready' : 'missing', model: model.name, done, total, problem, computer: now, speed: server.speed() };
    },
    /** Starts or continues the download. Nothing large is ever fetched without this being asked for. */
    install() {
      if (abort) return;
      const current = (abort = new AbortController());
      problem = null;
      working = get(current.signal)
        .catch((error: Error) => {
          if (current.signal.aborted) return;
          problem = error instanceof Damaged ? 'damaged' : (error as NodeJS.ErrnoException).code === 'ENOSPC' ? 'space' : error instanceof TypeError || /server answered|terminated/.test(error.message) ? 'offline' : 'internal';
        })
        .finally(() => { abort = null; });
    },
    async pause() {
      abort?.abort();
      await working;
    },
    /** Deletes the model to free its space. */
    async remove() {
      abort?.abort();
      await working;
      await server.stop();
      await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
      problem = null;
    },
    async stop() {
      abort?.abort();
      await Promise.all([working, server.stop()]);
    },
  };
}
export type LocalAi = ReturnType<typeof localAi>;

/** Windows 10 and later come with a tar that opens zip files. */
async function unpack(archive: string, target: string) {
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  if ((await output(tar, ['-xf', archive, '-C', target])) === null) throw new Damaged(path.basename(archive));
  await rm(archive, { force: true });
}
