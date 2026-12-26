import { readFile, rename, writeFile } from 'node:fs/promises';
import { AiError, claude, claudeCost, gemini, type Ai, type ClaudeModel } from '@fahim/ai';
import type { Settings, SettingsChange } from '@fahim/contracts';
import type { LocalAi } from '@fahim/local-ai';
import { geminiVoice, type Voice } from '@fahim/voice';
import { Refused } from '../errors.ts';

interface Saved { provider: Settings['provider']; claudeModel: ClaudeModel; claudeKey: string; geminiKey: string }
const EMPTY: Saved = { provider: 'local', claudeModel: 'claude-opus-5-6', claudeKey: '', geminiKey: '' };
const hint = (key: string) => (key ? `…${key.slice(-4)}` : null);
/** What a graphics card with 8 to 12 GB writes in a second, until this computer has been measured. */
const USUAL_SPEED = 28;

/** Which AI answers. The one on this computer is the default, and Claude and Gemini are only there for a student who adds a key. */
export function settingsFile(file: string, local: LocalAi) {
  const read = async (): Promise<Saved> => {
    const text = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return '{}'; throw error; });
    const saved = { ...EMPTY, ...(JSON.parse(text) as Partial<Saved>) };
    const key = { local: 'none needed', claude: saved.claudeKey, gemini: saved.geminiKey }[saved.provider];
    return key ? saved : { ...saved, provider: 'local' };
  };
  const show = async (s: Saved): Promise<Settings> => ({ provider: s.provider, claudeModel: s.claudeModel, claudeKey: hint(s.claudeKey), geminiKey: hint(s.geminiKey), ready: s.provider !== 'local' || (await local.isReady()) });
  return {
    local,
    show: async () => show(await read()),
    async change(change: SettingsChange): Promise<Settings> {
      const next = { ...(await read()), ...change };
      // A key is tried before it is saved, so a wrong one is caught here and not in the middle of a lecture.
      if (change.claudeKey) await claude(change.claudeKey, next.claudeModel).check().catch((e: unknown) => { throw badKey(e, 'Claude'); });
      if (change.geminiKey) await gemini(change.geminiKey).check().catch((e: unknown) => { throw badKey(e, 'Gemini'); });
      if (change.provider === 'claude' && !next.claudeKey) throw new Refused(409, 'no_key', 'ضيف مفتاح Claude الأول.');
      if (change.provider === 'gemini' && !next.geminiKey) throw new Refused(409, 'no_key', 'ضيف مفتاح Gemini الأول.');
      await writeFile(`${file}.new`, JSON.stringify(next, null, 2), { mode: 0o600 });
      await rename(`${file}.new`, file);
      return show(await read());
    },
    async ai(): Promise<{ ai: Ai; model: string }> {
      const s = await read();
      if (s.provider === 'claude') return { ai: claude(s.claudeKey, s.claudeModel), model: s.claudeModel };
      if (s.provider === 'gemini') return { ai: gemini(s.geminiKey), model: 'gemini' };
      if (!(await local.isReady())) throw new Refused(409, 'no_model', 'نزّل الموديل المحلي الأول من الإعدادات.');
      return { ai: local.ai, model: 'local' };
    },
    /** Null when there is no natural voice. The computer's own voice is used then. */
    async voice(): Promise<Voice | null> {
      const { geminiKey } = await read();
      return geminiKey ? geminiVoice(geminiKey) : null;
    },
    /** What an analysis will roughly take, from its size alone. */
    async estimate(size: { slides: number; pictures: number; letters: number; lines: number }): Promise<{ cost: number | null; minutes: number | null }> {
      const s = await read();
      const output = size.slides * 350 + 5000 + size.lines * 420; // explanation, its review, and the thinking behind both
      if (s.provider === 'gemini') return { cost: null, minutes: null };
      if (s.provider === 'local') return { cost: 0, minutes: Math.ceil((size.slides * 170 + 3000 + size.lines * 130) / ((await local.status()).speed || USUAL_SPEED) / 60 + size.pictures * 0.15) };
      const text = size.letters / 3;
      const parts = Math.max(1, Math.round(size.slides / 5));
      return { cost: claudeCost(s.claudeModel, { input: text * 2 + size.pictures * 1300 + 1500 * parts, written: text, cached: text * parts * 2, output }), minutes: null };
    },
  };
}
export type SettingsFile = ReturnType<typeof settingsFile>;

function badKey(error: unknown, name: string) {
  if (!(error instanceof AiError)) return error;
  if (error.problem === 'offline' || error.problem === 'busy') return new Refused(502, 'no_answer', `مقدرناش نوصل لـ${name} عشان نتأكد من المفتاح. اتأكد من النت وجرّب تاني.`);
  return new Refused(400, 'bad_key', `مفتاح ${name} ده مش شغال. انسخه تاني كامل من غير مسافات.`);
}
