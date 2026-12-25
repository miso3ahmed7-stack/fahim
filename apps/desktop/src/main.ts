// The desktop shell: a window over the same web app, and the switch that starts the local server.
// No product feature belongs here. A feature written in the web app is already in this one.
import path from 'node:path';
import { app, BrowserWindow, dialog, Menu, session, shell, utilityProcess, type UtilityProcess } from 'electron';

const START_LIMIT = 90_000; // the first run creates the database
const STOP_LIMIT = 12_000;
const TEXT = {
  title: 'فاهم مقدرش يفتح',
  slow: 'السيرفر اتأخر في الرد.',
  stopped: 'السيرفر وقف فجأة. اللي اتحفظ موجود.',
  buttons: ['جرّب تاني', 'اقفل'],
};

let window: BrowserWindow | null = null;
let server: UtilityProcess | null = null;
let quitting = false;

const resources = app.isPackaged ? process.resourcesPath : path.join(import.meta.dirname, '..');

/** Starts the local server, or finds the one already running, and answers with its address. */
function startServer(): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(path.join(resources, 'server', 'local.js'), [], {
      serviceName: 'Fahim server',
      stdio: 'ignore',
      env: { ...process.env, FAHIM_WEB: path.join(resources, 'web'), FAHIM_MIGRATIONS: path.join(resources, 'migrations'), FAHIM_POSTGRES: path.join(resources, 'postgres') },
    });
    server = child;
    const timer = setTimeout(() => fail(TEXT.slow), START_LIMIT);
    const fail = (message: string) => {
      clearTimeout(timer);
      child.kill();
      reject(new Error(message));
    };
    child.on('message', (report: { type: 'ready'; url: string } | { type: 'failed'; message: string }) => {
      if (report.type === 'failed') return fail(report.message);
      clearTimeout(timer);
      resolve(report.url);
    });
    child.once('exit', () => {
      if (server === child) server = null;
      fail(TEXT.stopped);
      if (!quitting && window?.webContents.getURL().startsWith('http')) void open(TEXT.stopped);
    });
  });
}

async function stopServer() {
  const child = server;
  if (!child) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve();
    }, STOP_LIMIT);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.postMessage('stop');
  });
}

/** Shows the splash, starts the server, then the app. `problem` skips straight to the question. */
async function open(problem?: string) {
  if (!window) return;
  try {
    if (problem) throw new Error(problem);
    await window.loadFile(path.join(import.meta.dirname, 'splash.html'));
    const url = await startServer();
    keepInside(window, new URL(url).origin);
    await window.loadURL(url);
  } catch (error) {
    if (quitting || !window) return;
    const { response } = await dialog.showMessageBox(window, { type: 'error', title: TEXT.title, message: TEXT.title, detail: (error as Error).message, buttons: TEXT.buttons, defaultId: 0, cancelId: 1, noLink: true });
    if (response === 0) return open();
    app.quit();
  }
}

/** The window shows Fahim only. Links to anywhere else open in the normal browser. */
function keepInside(target: BrowserWindow, home: string) {
  const { webContents } = target;
  const outside = (url: string) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
  };
  webContents.removeAllListeners('will-navigate');
  webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin === home) return;
    event.preventDefault();
    outside(url);
  });
  webContents.setWindowOpenHandler(({ url }) => {
    outside(url);
    return { action: 'deny' };
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('before-quit', (event) => {
    if (quitting) return;
    quitting = true;
    event.preventDefault(); // the database closes properly first
    void stopServer().finally(() => app.quit());
  });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
    session.defaultSession.setSpellCheckerEnabled(false); // it would download word lists from Google
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
    window = new BrowserWindow({
      width: 1280,
      height: 820,
      minWidth: 380,
      minHeight: 560,
      backgroundColor: '#0b4a4d',
      icon: path.join(import.meta.dirname, 'icon.png'),
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
    });
    window.on('closed', () => (window = null));
    void open();
  });
}
