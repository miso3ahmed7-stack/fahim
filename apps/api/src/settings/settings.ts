import { readFile, rename, writeFile } from 'node:fs/promises';
import { claude, claudeCost, gemini, AiError, type Ai, type ClaudeModel } from '@fahim/ai';
import type { Settings, SettingsChange } from '@fahim/contracts';
import { geminiVoice, type Voice } from '@fahim/voice';
import { Refused } from '../errors.ts';
import { fakeAi, fakeVoice } from './fake.ts';

interface Saved { provider: Settings['provider']; claudeModel: ClaudeModel; claudeKey: string; geminiKey: string }
const EMPTY: Saved = { provider: 'claude', claudeModel: 'claude-opus-5-6', claudeKey: '', geminiKey: '' };
const hint = (key: string) => (key ? `…${key.slice(-4)}` : null);

/** The student's AI choices and keys, in a file only this computer's user can read. Keys go in and never come out. */
export function settingsFile(file: string, fake = false) {
  const read = async (): Promise<Saved> => {
    const text = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return '{}'; throw error; });
    return { ...EMPTY, ...(JSON.parse(text) as Partial<Saved>) };
  };
  const show = (s: Saved): Settings => ({ provider: s.provider, claudeModel: s.claudeModel, claudeKey: hint(s.claudeKey), geminiKey: hint(s.geminiKey), ready: fake || Boolean(s.provider === 'claude' ? s.claudeKey : s.geminiKey) });
  return {
    show: async () => show(await read()),
    async change(change: SettingsChange): Promise<Settings> {
      const next = { ...(await read()), ...change };
      // With one key there is only one possible choice, so it is made.
      if (change.geminiKey && !next.claudeKey) next.provider = 'gemini';
      if (change.claudeKey && !next.geminiKey) next.provider = 'claude';
      // A key is tried before it is saved, so a wrong one is caught here and not in the middle of a lecture.
      if (change.claudeKey) await claude(change.claudeKey, next.claudeModel).check().catch((e: unknown) => { throw badKey(e, 'Claude'); });
      if (change.geminiKey) await gemini(change.geminiKey).check().catch((e: unknown) => { throw badKey(e, 'Gemini'); });
      await writeFile(`${file}.new`, JSON.stringify(next, null, 2), { mode: 0o600 });
      await rename(`${file}.new`, file);
      return show(next);
    },
    async ai(): Promise<{ ai: Ai; model: string }> {
      if (fake) return { ai: fakeAi, model: 'fake' };
      const s = await read();
      const key = s.provider === 'claude' ? s.claudeKey : s.geminiKey;
      if (!key) throw new Refused(409, 'no_key', 'محتاج تضيف مفتاح الـAI الأول من الإعدادات.');
      return s.provider === 'claude' ? { ai: claude(key, s.claudeModel), model: s.claudeModel } : { ai: gemini(key), model: 'gemini' };
    },
    /** Null when there is no voice key. The computer's own voice is used then. */
    async voice(): Promise<Voice | null> {
      if (fake) return fakeVoice;
      const { geminiKey } = await read();
      return geminiKey ? geminiVoice(geminiKey) : null;
    },
    /** What an analysis will roughly cost, from its size alone. */
    async estimate(size: { slides: number; pictures: number; letters: number; lines: number }): Promise<number | null> {
      const s = await read();
      if (s.provider !== 'claude') return null;
      const text = size.letters / 3;
      const parts = Math.max(1, Math.round(size.slides / 5));
      const input = text * 2 + size.pictures * 1300 + 1500 * parts;
      const output = size.slides * 350 + 5000 + size.lines * 420; // explanation, its review, and the thinking behind both
      return claudeCost(s.claudeModel, { input, written: text, cached: text * parts * 2, output });
    },
  };
}
export type SettingsFile = ReturnType<typeof settingsFile>;

function badKey(error: unknown, name: string) {
  if (!(error instanceof AiError)) return error;
  if (error.problem === 'offline' || error.problem === 'busy') return new Refused(502, 'no_answer', `مقدرناش نوصل لـ${name} عشان نتأكد من المفتاح. اتأكد من النت وجرّب تاني.`);
  return new Refused(400, 'bad_key', `مفتاح ${name} ده مش شغال. انسخه تاني كامل من غير مسافات.`);
}
