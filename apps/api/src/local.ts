// Runs the whole product on this computer: database, API and the built web app behind one address.
// The desktop app starts this file, and so does `npm start`. Both open the same address over the same data.
import path from 'node:path';
import { announce, findRunning, foldersIn, freePort, homeFolder, loadSettings, startDatabase, withdraw } from '@fahim/local-runtime';
import { connect, prepare } from '@fahim/database';
import { folderStorage } from '@fahim/storage';
import { buildApp } from './app.ts';
import { localAi } from '@fahim/local-ai';
import { settingsFile } from './settings/settings.ts';

type Report = { type: 'ready'; url: string } | { type: 'failed'; message: string };
/** Electron gives a started process a parentPort; plain Node does not. */
const parent = (process as unknown as { parentPort?: { postMessage(m: Report): void; on(event: 'message', f: (e: { data: unknown }) => void): void } }).parentPort;

const folders = foldersIn(homeFolder());
const tell = (report: Report) => {
  parent?.postMessage(report);
  if (report.type === 'ready') console.log(`\n  Fahim: ${report.url}\n  Stop:  Ctrl+C\n`);
  else console.error(`\n✘ ${report.message}\n`);
};

async function start() {
  const running = await findRunning(folders);
  if (running) {
    tell({ type: 'ready', url: running.ui });
    return async () => {}; // someone else's to stop
  }
  const settings = await loadSettings(folders);
  const local = await startDatabase(folders, settings, process.env.FAHIM_POSTGRES);
  const database = connect(local.address, (error) => app.log.warn({ reason: error.message }, 'database problem'));
  const app = buildApp({
    database,
    library: { db: database.db, storage: folderStorage(folders.files), settings: settingsFile(folders.ai, localAi(folders.localAi, folders.logs)) },
    webFolder: process.env.FAHIM_WEB ?? path.resolve(import.meta.dirname, '../../web/dist'),
    logger: { level: 'info', file: path.join(folders.logs, 'server.log') },
  });
  const stop = async () => {
    try {
      await withdraw(folders);
      await app.close();
      await database.close();
    } finally {
      await local.stop(); // whatever went wrong before, the database closes properly
    }
  };
  try {
    await prepare(database, process.env.FAHIM_MIGRATIONS);
    const url = await app.listen({ host: '127.0.0.1', port: await freePort(settings.apiPort) });
    const open = url.replace('127.0.0.1', 'localhost');
    await announce(folders, { api: url, ui: open });
    tell({ type: 'ready', url: open });
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}

let stopping = false;
start().then(
  (stop) => {
    const end = async () => {
      if (stopping) return;
      stopping = true;
      await stop();
      process.exit(0);
    };
    parent?.on('message', (event) => event.data === 'stop' && void end());
    process.on('SIGINT', end);
    process.on('SIGTERM', end);
  },
  (error: Error) => {
    tell({ type: 'failed', message: error.message });
    setTimeout(() => process.exit(1), 200); // lets the message reach the desktop app
  },
);
