// Invented lectures built in code. This repository is public, so no real lecture may be used as a test file.
import { writeFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';

export interface SampleSlide { text?: string[]; table?: string[][]; notes?: string[]; hidden?: boolean }
const p = (t: string) => `<a:p><a:r><a:t>${t}</a:t></a:r></a:p>`;
const body = (rows: string[]) => `<p:sp><p:txBody>${rows.map(p).join('')}</p:txBody></p:sp>`;
const table = (rows: string[][]) => `<a:tbl>${rows.map((r) => `<a:tr>${r.map((c) => `<a:tc><a:txBody>${p(c)}</a:txBody></a:tc>`).join('')}</a:tr>`).join('')}</a:tbl>`;
const NS = 'xmlns:a="a" xmlns:p="p" xmlns:r="r"';
const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/>`;
const rels = (all: string[]) => strToU8(`<Relationships>${all.join('')}</Relationships>`);

export function writePptx(file: string, slides: SampleSlide[]) {
  const parts: Record<string, Uint8Array> = {
    'ppt/presentation.xml': strToU8(`<p:presentation ${NS}><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${i}" r:id="r${i}"/>`).join('')}</p:sldIdLst></p:presentation>`),
    'ppt/_rels/presentation.xml.rels': rels(slides.map((_, i) => rel(`r${i}`, 'slide', `slides/slide${i + 1}.xml`))),
  };
  slides.forEach((s, i) => {
    const number = '<a:p><a:fld type="slidenum"><a:t>99</a:t></a:fld></a:p>';
    parts[`ppt/slides/slide${i + 1}.xml`] = strToU8(`<p:sld ${NS}${s.hidden ? ' show="0"' : ''}>${body(s.text ?? [])}${s.table ? table(s.table) : ''}${number}</p:sld>`);
    parts[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rels(s.notes ? [rel('n', 'notesSlide', `../notesSlides/n${i + 1}.xml`)] : []);
    if (s.notes) parts[`ppt/notesSlides/n${i + 1}.xml`] = strToU8(`<p:notes ${NS}>${body(s.notes)}</p:notes>`);
  });
  writeFileSync(file, zipSync(parts));
}

/** A small PDF: one page for each list of rows. */
export function writePdf(file: string, pages: string[][]) {
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  for (const [i, rows] of pages.entries()) {
    const content = rows.map((r, n) => `BT /F1 20 Tf 40 ${500 - n * 30} Td (${r}) Tj ET`).join('\n');
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 720 540]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${content.length}>>stream\n${content}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const start = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return start; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  writeFileSync(file, out, 'latin1');
}
