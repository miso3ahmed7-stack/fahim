import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type { Folders } from './home.ts';

const port = z.number().int().min(1024).max(65535);
const Settings = z.object({ databasePassword: z.string().min(32), databasePort: port, apiPort: port });
export type Settings = z.infer<typeof Settings>;

/** Reads this computer's settings, creating them on the first run. The password is made here and never leaves. */
export async function loadSettings(folders: Folders): Promise<Settings> {
  const text = await readFile(folders.settings, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (text !== null) {
    try {
      return Settings.parse(JSON.parse(text));
    } catch {
      // Writing new settings would lose the password of the existing database, so stop instead.
      throw new Error(`The settings file is damaged: ${folders.settings}`);
    }
  }
  const settings: Settings = { databasePassword: randomBytes(24).toString('hex'), databasePort: 5433, apiPort: 4000 };
  await mkdir(folders.home, { recursive: true, mode: 0o700 });
  await writeFile(`${folders.settings}.new`, JSON.stringify(settings, null, 2), { mode: 0o600 });
  await rename(`${folders.settings}.new`, folders.settings);
  return settings;
}
