import type { Lecture, Question, Section } from './types.ts';

/** Lines of the lecture that no point explains. The product's main promise is that this list is empty. */
export const missedLines = (lecture: Lecture) => {
  const explained = new Set(lecture.sections.flatMap((s) => s.points.flatMap((p) => p.lines)));
  return lecture.slides.flatMap((s) => s.lines).filter((l) => !explained.has(l.id));
};
export const slidesOf = (lecture: Lecture, section: Section) => lecture.slides.filter((s) => section.slides.includes(s.number));
export const slideOfLine = (line: string) => Number(line.split('.')[0]);
export const score = (questions: Question[], answers: Record<string, number>) => questions.filter((q) => answers[q.id] === q.answer).length;

/** Where a dialogue is after `elapsed` seconds. */
export function turnAt(turns: { seconds: number }[], elapsed: number) {
  let end = 0;
  for (const [i, turn] of turns.entries()) if (elapsed < (end += turn.seconds)) return i;
  return Math.max(0, turns.length - 1);
}
