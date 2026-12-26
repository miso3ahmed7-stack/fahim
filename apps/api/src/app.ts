import { randomUUID } from 'node:crypto';
import serveFiles from '@fastify/static';
import Fastify, { type FastifyServerOptions } from 'fastify';
import type { ErrorResponse, HealthResponse } from '@fahim/contracts';
import type { Db } from '@fahim/database';
import type { Storage } from '@fahim/storage';
import { ZodError } from 'zod';
import { Refused } from './errors.ts';
import { createReader } from './library/reader.ts';
import { libraryRoutes } from './library/routes.ts';
import { settingsRoutes } from './settings/routes.ts';
import type { SettingsFile } from './settings/settings.ts';
import { studyRoutes } from './study/routes.ts';
import { createWorker } from './study/worker.ts';

const INTERNAL = { code: 'internal', message: 'حصلت مشكلة عندنا. جرّب تاني.' };
const BAD_REQUEST = { code: 'bad_request', message: 'الطلب ناقص أو مش مفهوم.' };
const MESSAGES: Record<number, typeof INTERNAL> = {
  403: { code: 'forbidden', message: 'الطلب ده مش مسموح بيه.' },
  404: { code: 'not_found', message: 'الصفحة أو البيانات دي مش موجودة.' },
  413: { code: 'too_large', message: 'البيانات أكبر من المسموح.' },
};
const PAGE_HEADERS = {
  // Radix adds a small <style> while a dialog is open, which is why inline styles are allowed. Scripts are not.
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

export interface AppOptions {
  database: { isUp(): Promise<boolean> };
  /** Lectures and subjects. Left out by tests that do not need them. */
  library?: { db: Db; storage: Storage; settings: SettingsFile };
  /** Other hosts, beside localhost on the API's own port, that may show the app. */
  allowedHosts?: string[];
  /** The built web app. Left out in development, where Vite serves it. */
  webFolder?: string;
  logger?: FastifyServerOptions['logger'];
}

/** Builds the server without starting it, so tests can use it directly. */
export function buildApp({ database, library, allowedHosts = [], webFolder, logger = false }: AppOptions) {
  // A browser keeps spare connections open that never ask for anything, and closing would wait for them.
  const app = Fastify({ logger, genReqId: () => randomUUID(), forceCloseConnections: true });

  const failure = (status: number, requestId: string): ErrorResponse => {
    const known = MESSAGES[status] ?? (status < 500 ? BAD_REQUEST : INTERNAL);
    return { error: { ...known, requestId } };
  };
  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    if (error instanceof Refused) return reply.code(error.statusCode).send({ error: { code: error.code, message: error.message, requestId: request.id } } satisfies ErrorResponse);
    if (error instanceof ZodError) return reply.code(400).send(failure(400, request.id));
    const status = error.statusCode && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
    if (status === 500) request.log.error(error); // details go to the log, never to the browser
    return reply.code(status).send(failure(status, request.id));
  });

  // Any web page open in the same browser can send requests to this computer. Unknown hosts and origins are refused.
  app.addHook('onRequest', async (request, reply) => {
    const known = (host: string) => /^(localhost|127\.0\.0\.1)$/.test(host.replace(/:\d+$/, '')) || allowedHosts.includes(host);
    const origin = request.headers.origin;
    const from = origin === undefined ? null : URL.canParse(origin) ? new URL(origin).host : '';
    const trusted = from === null || from === request.headers.host || allowedHosts.includes(from);
    if (!known(request.headers.host ?? '') || !trusted) return reply.code(403).send(failure(403, request.id));
  });

  app.get('/api/v1/health', async (_request, reply): Promise<HealthResponse> => {
    const up = await database.isUp();
    if (!up) reply.code(503);
    return { app: 'fahim', status: up ? 'ok' : 'degraded', database: up ? 'up' : 'down' };
  });

  if (library) {
    const reader = createReader(library.db, library.storage, app.log);
    const worker = createWorker(library.db, library.storage, library.settings, app.log);
    libraryRoutes(app, library.db, library.storage, reader, worker.halt);
    settingsRoutes(app, library.settings);
    studyRoutes(app, library.db, library.storage, library.settings, worker);
    app.addHook('onReady', async () => { await reader.resume(); await worker.tidy(); });
    app.addHook('onClose', () => Promise.all([reader.stop(), worker.stop().then(() => library.settings.local.stop())]).then(() => {}));
  }

  if (webFolder) void app.register(serveFiles, { root: webFolder, setHeaders: (reply) => void reply.headers(PAGE_HEADERS) });
  app.setNotFoundHandler((request, reply) => {
    // Addresses such as /lectures/12 belong to the web app, which reads them itself.
    const isPage = webFolder && request.method === 'GET' && !request.url.startsWith('/api/') && !/\.\w+$/.test(request.url.split('?')[0] ?? '');
    return isPage ? reply.sendFile('index.html') : reply.code(404).send(failure(404, request.id));
  });
  return app;
}
