import { homedir } from 'node:os';
import path from 'node:path';

type Env = Record<string, string | undefined>;
const isPlain = (text: string) => /^[\x20-\x7e]*$/.test(text);

/**
 * The one folder that holds everything the student saves. The web and desktop apps both use it, which is what makes
 * them one product. PostgreSQL on Windows cannot be trusted with paths outside plain Latin letters, so a user name
 * written in Arabic moves the folder to ProgramData.
 */
export function homeFolder(env: Env = process.env, platform: string = process.platform, user = homedir()) {
  if (env.FAHIM_HOME) return path.resolve(env.FAHIM_HOME);
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA ?? path.win32.join(user, 'AppData', 'Local');
    return path.win32.join(isPlain(local) ? local : (env.ProgramData ?? 'C:\\ProgramData'), 'Fahim');
  }
  if (platform === 'darwin') return path.posix.join(user, 'Library', 'Application Support', 'Fahim');
  return path.posix.join(env.XDG_DATA_HOME ?? path.posix.join(user, '.local', 'share'), 'fahim');
}

export const foldersIn = (home: string) => ({
  home,
  database: path.join(home, 'database'),
  files: path.join(home, 'files'),
  logs: path.join(home, 'logs'),
  settings: path.join(home, 'settings.json'),
  session: path.join(home, 'running.json'),
  /** The local model and the program that runs it, about 16 GB. */
  localAi: path.join(home, 'ai'),
  /** AI choices and keys. */
  ai: path.join(home, 'ai.json'),
});
export type Folders = ReturnType<typeof foldersIn>;
