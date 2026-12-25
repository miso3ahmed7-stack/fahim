import { expect, test } from 'vitest';
import { qualityOf, toLines, withoutPageNumber, withoutRepeats } from '../src/text.ts';
import { pagesOfSlides } from '../src/index.ts';

const page = (...lines: string[]) => lines.map((text) => ({ text, origin: 'page' as const }));

test('a bullet wrapped by the page becomes one line again', () => {
  expect(toLines(['Definition', '• Leakage of urine on effort,', 'coughing or sneezing', '•', 'The most common type'])).toEqual(['Definition', 'Leakage of urine on effort, coughing or sneezing', 'The most common type']);
  expect(toLines(['ضعف عضلات قاع الحوض •', 'نقص هرمون Estrogen •'])).toEqual(['ضعف عضلات قاع الحوض', 'نقص هرمون Estrogen']);
});
test('numbers and signs that carry meaning stay', () => {
  expect(toLines(['-5 degrees', '1. First', '2. Second', 'BMI > 30', 'P < 0.05'])).toEqual(['-5 degrees', '1. First', '2. Second', 'BMI > 30', 'P < 0.05']);
});
test('a long paragraph is cut without losing a word', () => {
  const text = Array.from({ length: 90 }, (_, i) => `word${i} is 3.${i}${i % 9 === 8 ? '.' : ''}`).join(' ');
  const lines = toLines([text]);
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.join(' ')).toBe(text);
});
test('only the page number itself is removed', () => {
  expect(withoutPageNumber(['Title', '12', 'End', '7'], 7, 20)).toEqual(['Title', '12', 'End']);
  expect(withoutPageNumber(['Title', '12'], 7, 20)).toEqual(['Title', '12']);
  expect(withoutPageNumber(['7 / 20', 'Title'], 7, 20)).toEqual(['Title']);
});
test('a footer on most pages is removed, and a repeated word inside a page is not', () => {
  const pages = Array.from({ length: 8 }, (_, i) => [`Title ${i}`, 'Treatment', 'a', 'b', 'c', 'Faculty of Physical Therapy']);
  expect(withoutRepeats(pages)[0]).toEqual(['Title 0', 'Treatment', 'a', 'b', 'c'].filter((l) => !['b', 'c'].includes(l)));
});
test('pages that were not read well are marked', () => {
  expect(qualityOf(page('Figure 1'))).toBe('picture');
  expect(qualityOf(page('Stress urinary incontinence is leakage on effort'))).toBe('text');
  expect(qualityOf(page('السلس البولي الإجهادي هو تسرب البول مع المجهود'))).toBe('text');
  expect(qualityOf(page('Vwuhvv xulqdub lqfrqwlqhqfh rq wkh hiiruw zlwk frxjklqj dqg vqhhclqj'))).toBe('garbled');
  expect(qualityOf(page('拐Ƃ⭠拐拐拐拐拐拐拐拐拐拐拐拐拐拐拐拐拐拐拐拐'))).toBe('garbled');
});
test('each slide gets its own picture, even when hidden slides are left out', () => {
  expect(pagesOfSlides([false, true, false], 3)).toEqual([0, 1, 2]);
  expect(pagesOfSlides([false, true, false], 2)).toEqual([0, undefined, 1]);
  expect(pagesOfSlides([false, true, false], 5)).toBeNull();
});
