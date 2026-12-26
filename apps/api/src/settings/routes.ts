import type { FastifyInstance } from 'fastify';
import { SettingsChange, type LocalAi } from '@fahim/contracts';
import type { SettingsFile } from './settings.ts';

export function settingsRoutes(app: FastifyInstance, settings: SettingsFile) {
  app.get('/api/v1/settings', () => settings.show());
  app.patch('/api/v1/settings', (request) => settings.change(SettingsChange.parse(request.body)));

  app.get('/api/v1/local-ai', (): Promise<LocalAi> => settings.local.status());
  app.post('/api/v1/local-ai/download', (_request, reply) => {
    settings.local.install();
    return reply.code(202).send();
  });
  app.delete('/api/v1/local-ai/download', async (_request, reply) => {
    await settings.local.pause();
    return reply.code(204).send();
  });
  app.delete('/api/v1/local-ai', async (_request, reply) => {
    await settings.local.remove();
    return reply.code(204).send();
  });
}
