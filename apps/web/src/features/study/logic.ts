import type { Clip, Run, Section, Turn } from '@fahim/contracts';

export const slideOf = (line: string) => Number(line.split('.')[0]);
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Which turn is being said at a moment inside a clip. Longer turns take longer to say. */
export function turnAt(turns: Turn[], clip: Clip, seconds: number): number {
  const said = turns.slice(clip.from, clip.to + 1);
  const letters = said.reduce((n, t) => n + t.text.length, 0);
  let left = (seconds / clip.seconds) * letters;
  for (const [i, t] of said.entries()) if ((left -= t.text.length) < 0) return clip.from + i;
  return clip.to;
}
/** Where a turn starts: its clip, and the second inside it. */
export function placeOf(turns: Turn[], clips: Clip[], turn: number): { clip: number; seconds: number } | null {
  const clip = clips.findIndex((c) => turn >= c.from && turn <= c.to);
  const found = clips[clip];
  if (!found) return null;
  const letters = (from: number, to: number) => turns.slice(from, to).reduce((n, t) => n + t.text.length, 0);
  return { clip, seconds: (letters(found.from, turn) / Math.max(1, letters(found.from, found.to + 1))) * found.seconds + 0.02 };
}
/** The first part the student has not finished, or the last one. */
export const nextSection = (sections: Section[]) => Math.max(0, sections.findIndex((s) => !s.understood) === -1 ? sections.length - 1 : sections.findIndex((s) => !s.understood));
/** The newest run of a job, which is the only one that says how things stand. */
export const lastRun = (runs: Run[], job: Run['job'], sectionId: string | null = null) => runs.find((r) => r.job === job && r.sectionId === sectionId);

const PROBLEMS: Record<string, { why: string; fix: string; settings?: boolean }> = {
  key: { why: 'المفتاح مش شغال.', fix: 'راجعه من الإعدادات، وكمّل من نفس المكان.', settings: true },
  credit: { why: 'الرصيد أو الحد المجاني خلص.', fix: 'اشحن رصيد، أو استنى لبكرة لو على الخطة المجانية. اللي خلص محفوظ.', settings: true },
  busy: { why: 'خدمة الـAI مشغولة.', fix: 'استنى دقيقة وكمّل. اللي خلص محفوظ.' },
  offline: { why: 'النت قطع.', fix: 'اتأكد من النت وكمّل. اللي خلص محفوظ.' },
  local: { why: 'الموديل المحلي وقف.', fix: 'اقفل البرامج اللي بتاكل من الرام أو كارت الشاشة، زي الألعاب، وكمّل. اللي خلص محفوظ.' },
  refused: { why: 'الـAI رفض يرد على جزء من المحاضرة.', fix: 'جرّب تكمّل. لو اتكررت، جرّب موديل تاني من الإعدادات.', settings: true },
  invalid: { why: 'رد الـAI طلع ناقص.', fix: 'كمّل تاني. اللي خلص محفوظ.' },
};
export const problemOfRun = (run: Pick<Run, 'problem'>) => PROBLEMS[run.problem ?? ''] ?? { why: 'حصلت مشكلة عندنا.', fix: 'جرّب تكمّل. اللي خلص محفوظ.' };
export const money = (dollars: number) => (dollars < 0.01 ? 'أقل من 0.01$' : `${dollars.toFixed(2)}$`);
