// npm run dev: starts the database, the API and the web app for development. Ctrl+C stops all three.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { homeAddresses, missingPackages, missingWindowsRuntime, nodeIsNew, portIsFree, ROOT } from './lib/project.mjs';

const WEB_PORT = 5173;
const phone = process.argv.includes('--phone'); // opens the web app, and only it, to the home Wi-Fi
const give = (message) => {
  console.error(`\n✘ ${message}\n`);
  process.exit(1);
};
if (!nodeIsNew()) give('Node.js is too old. Run: npm run doctor');
if (missingPackages().length) give('The project was updated and needs new packages. Run: npm install   then try again.');
if (missingWindowsRuntime()) give('Windows is missing a Microsoft file the database needs. Run: npm run doctor');

const { announce, findRunning, foldersIn, homeFolder, loadSettings, startDatabase, withdraw } = await import('../packages/local-runtime/src/index.ts');
const folders = foldersIn(homeFolder());
const running = await findRunning(folders);
if (running) give(`Fahim is already open at ${running.ui}. Close it first, or use it as it is.`);
const settings = await loadSettings(folders);
for (const port of [settings.apiPort, WEB_PORT]) if (!(await portIsFree(port))) give(`Another program is using port ${port}. Close it, then try again.`);

console.log('Starting the database (the first time takes a little longer)');
const database = await startDatabase(folders, settings).catch((error) => give(error.message));
const { host, port, user, password, database: name } = database.address;
const addresses = phone ? homeAddresses() : [];
const allowed = ['localhost', '127.0.0.1', ...addresses].map((a) => `${a}:${WEB_PORT}`);

// The password goes to the API alone.
const api = { ...process.env, DATABASE_URL: `postgresql://${user}:${password}@${host}:${port}/${name}`, API_PORT: settings.apiPort, FILES_FOLDER: folders.files, AI_SETTINGS: folders.ai, LOCAL_AI: folders.localAi, LOGS_FOLDER: folders.logs, ALLOWED_HOSTS: allowed.join() };
const web = { ...process.env, API_PORT: settings.apiPort, WEB_PORT, WEB_HOST: phone ? '0.0.0.0' : '127.0.0.1' };
const envFile = path.join(ROOT, '.env');
const children = [
  spawn(process.execPath, ['--watch', '--watch-preserve-output', ...(existsSync(envFile) ? [`--env-file=${envFile}`] : []), path.join('apps', 'api', 'src', 'main.ts')], { cwd: ROOT, stdio: 'inherit', env: api }),
  spawn(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')], { cwd: path.join(ROOT, 'apps', 'web'), stdio: 'inherit', env: web }),
];
let stopping = false;
const stop = async (code) => {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  await withdraw(folders);
  await database.stop();
  process.exit(code);
};
for (const [i, child] of children.entries())
  child.on('exit', (code) => {
    if (!stopping && code) console.error(`\n✘ ${['The API', 'The web app'][i]} stopped, so Fahim is closed. The first error above says why.\n`);
    void stop(code ?? 0);
  });
process.on('SIGINT', () => void stop(0));
process.on('SIGTERM', () => void stop(0));

const ui = `http://localhost:${WEB_PORT}`;
await announce(folders, { api: `http://127.0.0.1:${settings.apiPort}`, ui });
const links = phone ? addresses.map((a) => `  Phone: http://${a}:${WEB_PORT}\n`).join('') || '  Phone: no Wi-Fi address found on this computer\n' : '';
console.log(`\n  Fahim: ${ui}\n${links}  Stop:  Ctrl+C\n`);
