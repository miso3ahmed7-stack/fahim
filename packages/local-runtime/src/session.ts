import { readFile, rm, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type { Folders } from './home.ts';

const Session = z.object({ api: z.url(), ui: z.url() });
export type Session = z.infer<typeof Session>;

/** Tells the other app where Fahim is already open, so the two never run separate servers over the same data. */
export const announce = (folders: Folders, session: Session) => writeFile(folders.session, JSON.stringify(session));
export const withdraw = (folders: Folders) => rm(folders.session, { force: true });

export async function findRunning(folders: Folders): Promise<Session | null> {
  try {
    const session = Session.parse(JSON.parse(await readFile(folders.session, 'utf8')));
    const answer = (await (await fetch(`${session.api}/api/v1/health`, { signal: AbortSignal.timeout(2000) })).json()) as { app?: string };
    return answer.app === 'fahim' ? session : null; // the file can outlive a crash, so only a live answer counts
  } catch {
    return null;
  }
}
