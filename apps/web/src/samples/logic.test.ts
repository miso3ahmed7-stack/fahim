import { expect, test } from 'vitest';
import { sampleLecture as lecture } from './lecture.ts';
import { missedLines, score, turnAt } from './logic.ts';

test('the sample explains every line, and a gap would be noticed', () => {
  expect(missedLines(lecture)).toEqual([]);
  expect(missedLines({ ...lecture, sections: lecture.sections.slice(1) }).map((l) => l.id)).toEqual(['3.1', '3.2']);
});
test('every question and relation points at a real line', () => {
  const ids = new Set(lecture.slides.flatMap((s) => s.lines.map((l) => l.id)));
  for (const item of [...lecture.questions, ...lecture.relations]) expect(ids).toContain(item.line);
  for (const q of lecture.questions) expect(q.options[q.answer]).toBeDefined();
});
test('score counts right answers only', () => {
  expect(score(lecture.questions, { q1: 2, q2: 3 })).toBe(1);
});
test('the dialogue position follows the time', () => {
  const turns = [{ seconds: 5 }, { seconds: 3 }];
  expect([0, 4.9, 5, 99].map((t) => turnAt(turns, t))).toEqual([0, 0, 1, 1]);
});
