import { settingsFile, type SettingsFile } from '../../src/settings/settings.ts';
import { fakeAi, fakeVoice } from './fake.ts';

const computer = { gpu: { name: 'Test card', vramGb: 12, driverOk: true }, ramGb: 32, freeBytes: 1e12 };
/** The real settings, with a stand-in where the model and the voice would be. */
export function testSettings(file: string): SettingsFile {
  const local = { ai: fakeAi, isReady: async () => true, status: async () => ({ state: 'ready' as const, model: 'Test', done: 1, total: 1, problem: null, computer, speed: 40 }), install: () => {}, pause: async () => {}, remove: async () => {}, stop: async () => {} };
  return { ...settingsFile(file, local), voice: async () => fakeVoice };
}
