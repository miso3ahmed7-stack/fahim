import type { Line, Quality } from './types.ts';

const BULLET = /^(?:[•▪◦●○■□➢➤✓✔►▶❖·]\s*|[*–—-]\s+|o\s+(?=[A-Z]))/;
const BULLET_AT_END = /\s*[•▪◦●○■□➢➤►▶❖]$/;
const BULLET_ALONE = /^[•▪◦●○■□➢➤✓✔►▶❖·*o–—-]$/;
const NUMBERED = /^\(?(\d{1,2}|[a-zA-Z])[.)]\s+/;
const ARABIC = /[\u0600-\u06FF]/;
/** Tidied rows of a PowerPoint paragraph start with this, so two paragraphs are never joined. */
export const PARAGRAPH = '• ';

/** Repairs letters that PDF fonts store as drawings, and removes characters nobody can see. */
export const tidy = (text: string) =>
  text
    .replace(/[\uFB00-\uFB06\uFB50-\uFDFF\uFE70-\uFEFC]+/g, (m) => m.normalize('NFKC'))
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000E-\u001F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF\uFFFE\uFFFF]/g, '')
    .replace(/[\uF000-\uF0FF]/g, '•')
    .replace(/\s+/g, ' ')
    .trim();

/** Joins rows that the page only wrapped, so one bullet stays one line. */
export function toLines(rows: string[]): string[] {
  const out: string[] = [];
  let bulletAbove = false;
  for (const raw of rows) {
    let row = tidy(raw);
    if (!row) continue;
    if (BULLET_ALONE.test(row)) {
      bulletAbove = true;
      continue;
    }
    if (ARABIC.test(row) && BULLET_AT_END.test(row)) row = `• ${row.replace(BULLET_AT_END, '')}`; // read right to left, the bullet comes last
    const starts = bulletAbove || BULLET.test(row) || NUMBERED.test(row);
    bulletAbove = false;
    row = row.replace(BULLET, '');
    if (!row) continue;
    const above = out.at(-1);
    if (above !== undefined && !starts && continues(above, row)) out[out.length - 1] = /[a-z]-$/.test(above) ? above.slice(0, -1) + row : `${above} ${row}`;
    else out.push(row);
  }
  return out.flatMap((line) => split(line));
}
function continues(above: string, row: string) {
  if (/[.!?؟:]$/.test(above)) return false;
  return /^[a-z(,&]/.test(row) || /[,،&-]$|\b(and|or|of|the|to|in|with|for|by|a|an)$/i.test(above) || (ARABIC.test(row[0] ?? '') && above.length > 70);
}

/** Cuts a dense paragraph into several lines, between sentences when it can. No word is ever lost. */
function split(text: string, max = 420): string[] {
  if (text.length <= max * 1.4) return [text];
  const pack = (parts: string[]) =>
    parts.reduce<string[]>((out, part) => {
      const last = out.at(-1);
      if (last !== undefined && last.length + part.length < max) out[out.length - 1] = `${last} ${part}`;
      else out.push(part);
      return out;
    }, []);
  return pack(text.split(/(?<=[.!?؟])\s+/)).flatMap((part) => (part.length > max * 1.4 ? pack(part.split(' ')) : [part]));
}

/** Removes the page's own number, and only when it stands first or last. A lone number elsewhere can be a table cell. */
export const withoutPageNumber = (lines: string[], number: number, total: number) =>
  lines.filter((line, i) => {
    if (i !== 0 && i !== lines.length - 1) return true;
    const found = line.match(/^(?:page|slide|صفحة)?\s*(\d{1,3})(?:\s*(?:\/|of|من)\s*(\d{1,3}))?$/i);
    return !found || Number(found[1]) !== number || (found[2] !== undefined && Number(found[2]) !== total);
  });

/** Headers and footers that repeat on most pages say nothing new. */
export function withoutRepeats(pages: string[][]): string[][] {
  if (pages.length < 6) return pages;
  const seen = new Map<string, number>();
  for (const page of pages) for (const line of new Set(page)) seen.set(line, (seen.get(line) ?? 0) + 1);
  return pages.map((page) => page.filter((line, i) => !((seen.get(line) ?? 0) > pages.length * 0.6 && line.length < 90 && (i === 0 || i >= page.length - 3))));
}

export function qualityOf(lines: Line[]): Quality {
  const text = lines.filter((l) => l.origin === 'page').map((l) => l.text).join(' ');
  const letters = text.replace(/\s/g, '');
  if (letters.length < 20) return 'picture';
  const strange = letters.replace(/[\p{Script=Latin}\p{Script=Arabic}\p{Script=Greek}\p{N}\p{P}\p{S}\p{M}]/gu, '').length;
  if (strange / letters.length > 0.15 || (text.match(/\uFFFD/g)?.length ?? 0) / letters.length > 0.05) return 'garbled';
  // A font without a proper letter table gives words such as "lqfrqwlqhqfh". About 4 in 10 English letters are vowels.
  const latin = text.replace(/[^a-z]/g, '');
  return latin.length >= 50 && latin.replace(/[^aeiouy]/g, '').length / latin.length < 0.22 ? 'garbled' : 'text';
}
