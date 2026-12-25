import { expect, test } from 'vitest';
import { countOf, daysUntil, problemOf } from './words.ts';

test('counts are written the way people say them', () => {
  expect([1, 2, 3, 10, 11, 40, 103].map((n) => countOf(n))).toEqual(['صفحة واحدة', 'صفحتين', '3 صفحات', '10 صفحات', '11 صفحة', '40 صفحة', '103 صفحات']);
  expect(countOf(1, 'slide')).toBe('سلايد واحد');
});
test('days until an exam follow the calendar, not the hour', () => {
  expect(daysUntil('2027-01-03', new Date(2026, 11, 25, 23, 50))).toBe(9);
  expect(daysUntil('2026-12-25', new Date(2026, 11, 25, 1))).toBe(0);
});
test('an unknown problem still gives a next step', () => expect(problemOf({ problem: 'new' }).fix).toContain('جرّب تاني'));
