import { expect, test } from 'vitest';
import type { Section } from '@fahim/contracts';
import { nextSection, placeOf, problemOfRun, turnAt } from './logic.ts';

const turns = [10, 30, 20, 20].map((n) => ({ speaker: 'student' as const, text: 'x'.repeat(n) }));
const clips = [{ from: 0, to: 1, seconds: 4 }, { from: 2, to: 3, seconds: 10 }];
test('the words follow the voice, and choosing words moves the voice', () => {
  expect([0, 0.9, 1.1, 4, 99].map((s) => turnAt(turns, { from: 0, to: 1, seconds: 4 }, s))).toEqual([0, 0, 1, 1, 1]);
  for (const turn of [0, 1, 2, 3]) {
    const place = placeOf(turns, clips, turn);
    expect(turnAt(turns, clips[place?.clip ?? -1] ?? { from: 0, to: 0, seconds: 1 }, place?.seconds ?? 0)).toBe(turn);
  }
  expect(placeOf(turns, clips.slice(0, 1), 3)).toBeNull();
});
test('study goes on from the first part that is not finished', () => {
  const of = (...done: boolean[]) => nextSection(done.map((understood) => ({ understood }) as Section));
  expect([of(true, false, false), of(true, true), of(false)]).toEqual([1, 1, 0]);
});
test('an unknown problem still gives a next step', () => expect(problemOfRun({ problem: 'x' }).fix).toBeTruthy());
