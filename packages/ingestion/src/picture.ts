import sharp, { type Sharp } from 'sharp';
import { Unreadable, type Picture } from './types.ts';

const LONGEST = 1800;
sharp.cache(false);

/** Saves a picture twice: large to read from, and small for lists. */
async function save(source: Sharp): Promise<Picture> {
  const { data, info } = await source.resize({ width: LONGEST, height: LONGEST, fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  const small = await sharp(data).resize({ width: 360 }).webp({ quality: 72 }).toBuffer();
  return { large: data, small, width: info.width, height: info.height };
}
export const fromPixels = (pixels: Buffer, width: number, height: number) => save(sharp(pixels, { raw: { width, height, channels: 4 } }).flatten({ background: '#fff' }));
/** Phone photos carry their rotation as a note beside the pixels, so it is applied here. */
export const fromPhoto = (file: string) =>
  save(sharp(file, { limitInputPixels: 120_000_000 }).rotate().flatten({ background: '#fff' })).catch(() => {
    throw new Unreadable('damaged');
  });
