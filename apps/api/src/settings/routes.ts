import type { FastifyInstance } from 'fastify';
import { SettingsChange } from '@fahim/contracts';
import type { SettingsFile } from './settings.ts';

export function settingsRoutes(app: FastifyInstance, settings: SettingsFile) {
  app.get('/api/v1/settings', () => settings.show());
  app.patch('/api/v1/settings', (request) => settings.change(SettingsChange.parse(request.body)));
}
