import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { expect, test } from 'vitest';
import { openLecture } from '../src/index.ts';
import { writePdf, writePptx } from './samples.ts';

const folder = mkdtempSync(path.join(tmpdir(), 'fahim-read-'));
const file = (name: string) => path.join(folder, name);
const noOffice = async () => null;

test('a PDF gives its lines and a picture of each page', async () => {
  writePdf(file('a.pdf'), [['Stress incontinence', 'Leakage on effort', '1'], []]);
  const reading = await openLecture([file('a.pdf')]);
  expect(reading.units.map((u) => [u.number, u.quality, u.lines.map((l) => l.text)])).toEqual([[1, 'text', ['Stress incontinence', 'Leakage on effort']], [2, 'picture', []]]);
  const picture = await reading.picture(0);
  expect([picture?.width, picture?.height]).toEqual([1600, 1200]);
  expect((await sharp(picture?.small).metadata()).width).toBe(360);
  await reading.close();
});
test('PowerPoint text, tables, notes and hidden slides are all read, even without Office', async () => {
  writePptx(file('a.pptx'), [{ text: ['Causes', 'Weak pelvic floor'], notes: ['ركزوا على دي'] }, { table: [['', 'SUI'], ['Trigger', 'Cough']], hidden: true }]);
  const reading = await openLecture([file('a.pptx')], noOffice);
  expect(reading.units[0]?.lines).toEqual([{ text: 'Causes', origin: 'page' }, { text: 'Weak pelvic floor', origin: 'page' }, { text: 'ركزوا على دي', origin: 'notes' }]);
  expect(reading.units[1]?.lines.map((l) => l.text)).toEqual(['| SUI', 'Trigger | Cough']);
  expect(await reading.picture(0)).toBeNull();
});
test('PowerPoint pictures come from its PDF', async () => {
  writePptx(file('b.pptx'), [{ text: ['One'] }, { text: ['Two'] }]);
  const convert = async (_file: string, work: string) => { const pdf = path.join(work, 'b.pdf'); writePdf(pdf, [['One'], ['Two']]); return pdf; };
  const reading = await openLecture([file('b.pptx')], convert);
  expect((await reading.picture(1))?.width).toBe(1600);
  await reading.close();
});
test('photos keep their order and the rotation the phone saved', async () => {
  const photo = sharp({ create: { width: 40, height: 20, channels: 3, background: '#a00' } }).jpeg();
  await photo.withMetadata({ orientation: 6 }).toFile(file('1.jpg'));
  const reading = await openLecture([file('1.jpg')]);
  expect(reading.units[0]?.quality).toBe('picture');
  expect(await reading.picture(0)).toMatchObject({ width: 20, height: 40 });
});
test('a broken, empty or locked file says which it is', async () => {
  for (const name of ['x.pdf', 'x.pptx', 'x.docx']) {
    writeFileSync(file(name), 'not a lecture');
    await expect(openLecture([file(name)], noOffice)).rejects.toThrow('damaged');
    writeFileSync(file(name), '');
    await expect(openLecture([file(name)], noOffice)).rejects.toThrow('damaged');
  }
  writeFileSync(file('locked.pptx'), Buffer.from('d0cf11e0a1b11ae1', 'hex'));
  await expect(openLecture([file('locked.pptx')], noOffice)).rejects.toThrow('password');
});
