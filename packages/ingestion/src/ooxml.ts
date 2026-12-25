import { readFile } from 'node:fs/promises';
import path from 'node:path/posix';
import { DOMParser, type Element, type Node } from '@xmldom/xmldom';
import { strFromU8, unzipSync } from 'fflate';
import { PARAGRAPH, qualityOf, toLines, withoutRepeats } from './text.ts';
import { MAX_PAGES, Unreadable, type Line, type Unit } from './types.ts';

const MAX_XML = 200 * 1024 * 1024; // a tiny zip can unpack into gigabytes
type Parts = Record<string, Uint8Array>;

async function openZip(file: string): Promise<Parts> {
  const bytes = await readFile(file);
  if (bytes.length > 4 && bytes.readUInt32BE(0) === 0xd0cf11e0) throw new Unreadable('password'); // Office stores a locked file this way
  let size = 0;
  try {
    return unzipSync(bytes, {
      filter: (part) => {
        if (!/\.(xml|rels)$/.test(part.name)) return false;
        size += part.originalSize;
        if (size > MAX_XML) throw new Error('too large');
        return true;
      },
    });
  } catch {
    throw new Unreadable('damaged');
  }
}
function xml(parts: Parts, name: string): Element | null {
  const part = parts[name];
  if (!part) return null;
  try {
    return new DOMParser({ onError: (level) => { if (level === 'fatalError') throw new Error(level); } }).parseFromString(strFromU8(part), 'text/xml').documentElement;
  } catch {
    throw new Unreadable('damaged');
  }
}
const children = (node: Node) => Array.from(node.childNodes).filter((n): n is Element => n.nodeType === 1);

interface Relation { type: string; target: string }
function relationsOf(parts: Parts, name: string): Map<string, Relation> {
  const root = xml(parts, `${path.dirname(name)}/_rels/${path.basename(name)}.rels`);
  return new Map(
    (root ? children(root) : []).map((r) => {
      const target = r.getAttribute('Target') ?? '';
      return [r.getAttribute('Id') ?? '', { type: (r.getAttribute('Type') ?? '').split('/').pop() ?? '', target: target.startsWith('/') ? target.slice(1) : path.join(path.dirname(name), target) }];
    }),
  );
}

/** The slide number is added by PowerPoint, and "Fallback" repeats what is already there for older programs. */
const skipped = (n: Element) => n.nodeName === 'mc:Fallback' || (n.nodeName === 'a:fld' && n.getAttribute('type') === 'slidenum');
function textOf(node: Node): string {
  return children(node)
    .filter((n) => !skipped(n))
    .map((n) => (/^(a|w|m):t$/.test(n.nodeName) ? (n.textContent ?? '') : /^(a|w):(br|tab|cr)$/.test(n.nodeName) ? ' ' : textOf(n)))
    .join('');
}
/** Paragraphs and table rows in reading order. A table row stays one line, so its cells keep their meaning. */
function rowsOf(node: Node): string[] {
  return children(node)
    .filter((n) => !skipped(n))
    .flatMap((n) => {
      if (/^(a|w):tbl$/.test(n.nodeName)) {
        const rows = children(n).filter((r) => /:tr$/.test(r.nodeName));
        return rows.map((r) => children(r).filter((c) => /:tc$/.test(c.nodeName)).map((c) => rowsOf(c).map((t) => t.slice(PARAGRAPH.length)).join(' ')).join(' | ')).filter((r) => /[^\s|]/.test(r)).map((r) => PARAGRAPH + r);
      }
      if (!/^(a|w):p$/.test(n.nodeName)) return rowsOf(n);
      const text = textOf(n);
      return text.trim() ? [PARAGRAPH + text] : [];
    });
}

export interface Slides { units: Unit[]; hidden: boolean[] }
export async function readSlides(file: string): Promise<Slides> {
  const parts = await openZip(file);
  const main = 'ppt/presentation.xml';
  const root = xml(parts, main);
  if (!root) throw new Unreadable('damaged');
  const relations = relationsOf(parts, main);
  const names = Array.from(root.getElementsByTagName('p:sldId')).map((s) => relations.get(s.getAttribute('r:id') ?? '')?.target ?? '').filter((name) => parts[name]);
  if (names.length === 0) throw new Unreadable('empty');
  if (names.length > MAX_PAGES) throw new Unreadable('too_long');

  const hidden: boolean[] = [];
  const read = names.map((name) => {
    const slide = xml(parts, name);
    hidden.push(slide?.getAttribute('show') === '0');
    const linked = [...relationsOf(parts, name).values()];
    const partRows = (type: string) => linked.filter((r) => r.type === type).flatMap((r) => { const node = xml(parts, r.target); return node ? rowsOf(node) : []; });
    return { page: toLines([...(slide ? rowsOf(slide) : []), ...partRows('diagramData')]), notes: toLines(partRows('notesSlide')) };
  });
  const pages = withoutRepeats(read.map((r) => r.page));
  const units = read.map((r, i): Unit => {
    const lines = [...(pages[i] ?? []).map((text): Line => ({ text, origin: 'page' })), ...r.notes.map((text): Line => ({ text, origin: 'notes' }))];
    return { number: i + 1, kind: 'slide', quality: qualityOf(lines), lines };
  });
  return { units, hidden };
}

const LINES_IN_PART = 12;
/** Word files have no fixed pages, so without a PDF of it the text is cut into parts. */
export async function readDocument(file: string): Promise<Unit[]> {
  const root = xml(await openZip(file), 'word/document.xml');
  if (!root) throw new Unreadable('damaged');
  const lines = toLines(rowsOf(root)).map((text): Line => ({ text, origin: 'page' }));
  if (!lines.length) throw new Unreadable('empty');
  return Array.from({ length: Math.ceil(lines.length / LINES_IN_PART) }, (_, i) => ({ number: i + 1, kind: 'part', quality: 'text', lines: lines.slice(i * LINES_IN_PART, (i + 1) * LINES_IN_PART) }));
}
