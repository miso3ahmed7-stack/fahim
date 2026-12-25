import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import type { Folders } from './home.ts';
import { freePort } from './ports.ts';
import type { Settings } from './settings.ts';

const USER = 'fahim';
const DATABASE = 'fahim';
const MAJOR = '17';

export interface DatabaseAddress { host: string; port: number; user: string; password: string; database: string }
export interface LocalDatabase { address: DatabaseAddress; stop(): Promise<void> }

/** The PostgreSQL programs npm installed for this computer. The desktop app passes its own copy instead. */
export function installedPostgres(platform: string = process.platform, arch: string = process.arch) {
  const name = `@embedded-postgres/${platform === 'win32' ? 'windows' : platform}-${arch}`;
  try {
    return path.join(path.dirname(new URL(import.meta.resolve(name)).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'native');
  } catch {
    throw new Error(`PostgreSQL is not installed for this computer (${name}). Run: npm install`);
  }
}

/** Runs one PostgreSQL program and returns its exit code. Output goes to the log: a pipe would stay open after `pg_ctl start`. */
async function run(program: string, args: string[], log: string) {
  const code = await new Promise<number | null>((resolve, reject) => {
    const child = spawn(program, args, { stdio: 'ignore', windowsHide: true, env: { ...process.env, LC_ALL: 'C', LC_MESSAGES: 'C' } });
    child.once('error', reject);
    child.once('exit', resolve);
  });
  if (code !== 0) await appendFile(log, `${path.basename(program)} ${args[0]} ended with ${code}\n`).catch(() => {});
  return code;
}

/** Starts the local database, creating it on the first run. If it is already running, it is shared and left running. */
export async function startDatabase(folders: Folders, settings: Settings, programs = installedPostgres()): Promise<LocalDatabase> {
  const exe = (name: string) => path.join(programs, 'bin', process.platform === 'win32' ? `${name}.exe` : name);
  const log = path.join(folders.logs, 'database.log');
  const dir = folders.database;
  await mkdir(folders.logs, { recursive: true });

  if (!existsSync(path.join(dir, 'PG_VERSION'))) await create(exe('initdb'), folders, settings, log);
  const version = (await readFile(path.join(dir, 'PG_VERSION'), 'utf8')).trim();
  if (version !== MAJOR) throw new Error(`The saved data belongs to PostgreSQL ${version}, and this version of Fahim uses ${MAJOR}.`);

  const shared = (await run(exe('pg_ctl'), ['status', '-D', dir], log)) === 0;
  let port: number;
  if (shared) port = Number((await readFile(path.join(dir, 'postmaster.pid'), 'utf8')).split('\n')[3]);
  else {
    port = await freePort(settings.databasePort);
    // Only this computer can connect. Sockets are off so that a long folder name cannot break the start on Linux.
    const options = `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories=`;
    if ((await run(exe('pg_ctl'), ['start', '-D', dir, '-l', log, '-w', '-t', '60', '-o', options], log)) !== 0) throw new Error(`The database did not start. The reason is in ${log}`);
  }
  const address = { host: '127.0.0.1', port, user: USER, password: settings.databasePassword, database: DATABASE };
  const stop = async () => {
    if (!shared) await run(exe('pg_ctl'), ['stop', '-D', dir, '-m', 'fast', '-w', '-t', '30'], log);
  };
  try {
    await ensureDatabase(address);
  } catch (error) {
    await stop();
    throw error;
  }
  return { address, stop };
}

/** Builds the database beside its final place, so a power cut halfway cannot leave a broken one behind. */
async function create(initdb: string, folders: Folders, settings: Settings, log: string) {
  const draft = `${folders.database}-${randomBytes(4).toString('hex')}`;
  const password = `${draft}.pw`;
  try {
    await writeFile(password, settings.databasePassword, { mode: 0o600 });
    // One built-in locale everywhere: Windows' own Arabic locale can stop initdb.
    const code = await run(initdb, ['-D', draft, '-U', USER, `--pwfile=${password}`, '-A', 'scram-sha-256', '-E', 'UTF8', '--locale=C', '--locale-provider=builtin', '--builtin-locale=C.UTF-8'], log);
    if (code !== 0) throw new Error(`The database could not be created. The reason is in ${log}`);
    await settle(() => rename(draft, folders.database));
  } finally {
    await rm(password, { force: true });
    await rm(draft, { recursive: true, force: true });
  }
}

/** Antivirus programs on Windows can hold new files for a moment, so a refused rename is tried again for ten seconds. */
async function settle(action: () => Promise<void>) {
  for (let left = 20; ; left--) {
    try {
      return await action();
    } catch (error) {
      if (left === 0 || !['EPERM', 'EACCES', 'EBUSY'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

async function ensureDatabase(address: DatabaseAddress) {
  const client = new pg.Client({ ...address, database: 'postgres', connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    const found = await client.query('select 1 from pg_database where datname = $1', [DATABASE]);
    if (!found.rowCount) await client.query(`create database ${DATABASE}`);
  } finally {
    await client.end();
  }
}
