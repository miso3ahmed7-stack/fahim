// The ingestion engine: a lecture file goes in, and numbered lines with a picture of every page come out.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { toPdf } from './office.ts';
import { readDocument, readSlides } from './ooxml.ts';
import { readPdf } from './pdf.ts';
import { fromPhoto } from './picture.ts';
import { MAX_PAGES, Unreadable, type Picture, type Reading } from './types.ts';

export { forAi } from './picture.ts';
export * from './types.ts';
const PHOTO_TYPES = ['.jpg', '.jpeg', '.png', '.webp'];

/** Opens a lecture: one PDF, PowerPoint or Word file, or photos in order. */
export async function openLecture(files: string[], convert = toPdf): Promise<Reading> {
  const [first] = files;
  if (!first) throw new Unreadable('empty');
  const type = path.extname(first).toLowerCase();
  if (type === '.pdf') return readPdf(first);
  if (PHOTO_TYPES.includes(type)) {
    if (files.length > MAX_PAGES) throw new Unreadable('too_long');
    return {
      units: files.map((_, i) => ({ number: i + 1, kind: 'photo', quality: 'picture', lines: [] })),
      picture: (i) => (files[i] ? fromPhoto(files[i]) : Promise.resolve(null)),
      close: async () => {},
    };
  }

  // The slide's own text is exact, so only the pictures come from the PDF.
  const slides = type === '.pptx' ? await readSlides(first) : null;
  const work = await mkdtemp(path.join(tmpdir(), 'fahim-'));
  const clean = () => rm(work, { recursive: true, force: true }).catch(() => {});
  try {
    const converted = await convert(first, work);
    const pdf = converted ? await readPdf(converted) : null;
    await clean();
    if (!slides) return pdf ?? { units: await readDocument(first), picture: async () => null, close: async () => {} };
    const pages = pdf ? pagesOfSlides(slides.hidden, pdf.units.length) : null;
    return {
      units: slides.units,
      picture: async (i): Promise<Picture | null> => (pdf && pages && pages[i] !== undefined ? pdf.picture(pages[i]) : null),
      close: async () => pdf?.close(),
    };
  } catch (error) {
    await clean();
    throw error;
  }
}

/** Finds each slide's page in the PDF. Hidden slides may be left out of it, and a count that fits neither way is not trusted. */
export function pagesOfSlides(hidden: boolean[], pages: number): (number | undefined)[] | null {
  if (pages === hidden.length) return hidden.map((_, i) => i);
  if (pages !== hidden.filter((h) => !h).length) return null;
  let next = 0;
  return hidden.map((h) => (h ? undefined : next++));
}
