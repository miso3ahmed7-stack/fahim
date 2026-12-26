// Runs the whole app with stand-ins, to look at the screens without a model: node apps/api/test/support/serve.ts
import path from 'node:path';
import { connect, prepare } from '@fahim/database';
import { foldersIn, homeFolder, loadSettings, startDatabase } from '@fahim/local-runtime';
import { folderStorage } from '@fahim/storage';
import { buildApp } from '../../src/app.ts';
import { testSettings } from './settings.ts';

const folders = foldersIn(homeFolder());
const saved = await loadSettings(folders);
const local = await startDatabase(folders, saved);
const database = connect(local.address, (error) => console.error(error.message));
await prepare(database);
const settings = testSettings(folders.ai);

// A model that "downloads" in ten seconds.
const real = await settings.local.status();
let started = 0;
const state = () => (!started ? 'missing' : Date.now() - started < 10_000 ? 'downloading' : 'ready');
settings.local.isReady = async () => state() === 'ready';
settings.local.status = async () => ({ ...real, model: 'Gemma 4 26B', state: state(), total: 16.2e9, done: started ? Math.min(1, (Date.now() - started) / 10_000) * 16.2e9 : 0 });
settings.local.install = () => { started = Date.now(); };
settings.local.remove = async () => { started = 0; };

const app = buildApp({ database, library: { db: database.db, storage: folderStorage(folders.files), settings }, webFolder: path.resolve(import.meta.dirname, '../../../web/dist') });
console.log(await app.listen({ host: '127.0.0.1', port: 4000 }));
process.on('SIGTERM', () => void app.close().then(() => database.close()).then(() => local.stop()).then(() => process.exit(0)));
