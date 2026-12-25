import type { Lecture, LectureUnit } from '@fahim/contracts';

const PROBLEMS: Record<string, { why: string; fix: string }> = {
  password: { why: 'الملف عليه باسورد.', fix: 'افتحه، واحفظه من غير باسورد، وارفعه تاني.' },
  damaged: { why: 'الملف مش راضي يفتح.', fix: 'افتحه عندك واحفظه PDF من جديد، وارفعه تاني.' },
  empty: { why: 'الملف مفيهوش أي صفحات.', fix: 'اتأكد إن ده الملف الصح.' },
  too_long: { why: 'الملف أكبر من 400 صفحة.', fix: 'قسّمه لكذا محاضرة وارفعهم.' },
};
/** What went wrong with a lecture, and what the student can do. */
export const problemOf = (lecture: Pick<Lecture, 'problem'>) => PROBLEMS[lecture.problem ?? ''] ?? { why: 'حصلت مشكلة عندنا وإحنا بنقراها.', fix: 'جرّب تاني. لو اتكررت، احفظ الملف PDF وارفعه.' };

const NAMES = { slide: ['سلايد', 'سلايدين', 'سلايدات'], page: ['صفحة', 'صفحتين', 'صفحات'], photo: ['صورة', 'صورتين', 'صور'], part: ['جزء', 'جزئين', 'أجزاء'] } as const;
export const unitName = (kind: LectureUnit['kind']) => NAMES[kind][0];
/** Arabic counts change the word: صفحة واحدة، صفحتين، 3 صفحات، 40 صفحة. */
export function countOf(n: number, kind: LectureUnit['kind'] = 'page') {
  const [one, two, few] = NAMES[kind];
  if (n === 1) return `${one} ${kind === 'slide' || kind === 'part' ? 'واحد' : 'واحدة'}`;
  if (n === 2) return two;
  return `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : one}`;
}
/** Whole days from today until an exam. Negative once it has passed. */
export function daysUntil(date: string, today = new Date()) {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000);
}
