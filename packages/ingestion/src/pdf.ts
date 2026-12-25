import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { init } from '@embedpdf/pdfium';
import { fromPixels } from './picture.ts';
import { qualityOf, toLines, withoutPageNumber, withoutRepeats } from './text.ts';
import { MAX_PAGES, Unreadable, type Line, type Reading, type Unit } from './types.ts';

const RENDER_WIDTH = 1600;
const DRAW_NOTES = 0x01; // comments and highlights the doctor added to the PDF
const RED_FIRST = 0x10;
const ERROR_PASSWORD = 4;

/** Opens a PDF with PDFium, the reader inside Chrome. Each lecture gets its own copy, so its memory is freed after it. */
export async function readPdf(file: string): Promise<Reading> {
  const [wasm, bytes] = await Promise.all([readFile(createRequire(import.meta.url).resolve('@embedpdf/pdfium/pdfium.wasm')), readFile(file)]);
  const pdf = await init({ wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer });
  pdf.PDFiumExt_Init();
  const memory = pdf.pdfium;
  const { malloc, free } = memory.wasmExports as unknown as { malloc(size: number): number; free(at: number): void };
  // The memory grows, and a grown memory is a new array, so it is asked for again each time.
  const heap = memory as unknown as { HEAPU8: Uint8Array; HEAPF64: Float64Array };
  const at = malloc(bytes.length);
  heap.HEAPU8.set(bytes, at);
  const doc = pdf.FPDF_LoadMemDocument(at, bytes.length, '');
  if (!doc) throw new Unreadable(pdf.FPDF_GetLastError() === ERROR_PASSWORD ? 'password' : 'damaged');
  const total = pdf.FPDF_GetPageCount(doc);
  if (total === 0) throw new Unreadable('empty');
  if (total > MAX_PAGES) throw new Unreadable('too_long');

  /** The letters of one page, row by row. */
  function rowsOf(index: number): string[] {
    const page = pdf.FPDF_LoadPage(doc, index);
    if (!page) return [];
    const text = pdf.FPDFText_LoadPage(page);
    const box = malloc(32);
    try {
      const letters: { code: string; place: string }[] = [];
      for (let i = 0; i < pdf.FPDFText_CountChars(text); i++) {
        const code = pdf.FPDFText_GetUnicode(text, i);
        pdf.FPDFText_GetCharBox(text, i, box, box + 8, box + 16, box + 24);
        letters.push({ code: code ? String.fromCodePoint(code) : '', place: Array.from(heap.HEAPF64.slice(box / 8, box / 8 + 4), (n) => n.toFixed(2)).join() });
      }
      // لا is one drawing for two letters, and reading right to left turns them around: الأسباب becomes األسباب.
      for (let i = 1; i < letters.length; i++) {
        const [before, now] = [letters[i - 1], letters[i]];
        if (before && now && now.code === 'ل' && /[اأإآ]/.test(before.code) && before.place === now.place) [before.code, now.code] = [now.code, before.code];
      }
      return letters.map((l) => l.code).join('').split(/[\r\n]+/);
    } finally {
      free(box);
      pdf.FPDFText_ClosePage(text);
      pdf.FPDF_ClosePage(page);
    }
  }

  const pages: string[][] = [];
  for (let i = 0; i < total; i++) {
    pages.push(withoutPageNumber(toLines(rowsOf(i)), i + 1, total));
    if (i % 10 === 9) await new Promise(setImmediate); // lets the server answer other requests
  }
  const units = withoutRepeats(pages).map((page, i): Unit => {
    const lines = page.map((text): Line => ({ text, origin: 'page' }));
    return { number: i + 1, kind: 'page', quality: qualityOf(lines), lines };
  });

  return {
    units,
    async picture(index) {
      const page = pdf.FPDF_LoadPage(doc, index);
      if (!page) return null;
      const [w, h] = [pdf.FPDF_GetPageWidthF(page), pdf.FPDF_GetPageHeightF(page)];
      const scale = RENDER_WIDTH / Math.max(w, h);
      const [width, height] = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
      const bitmap = pdf.FPDFBitmap_Create(width, height, 0);
      try {
        pdf.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
        pdf.FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, DRAW_NOTES | RED_FIRST);
        const start = pdf.FPDFBitmap_GetBuffer(bitmap);
        return await fromPixels(Buffer.from(heap.HEAPU8.slice(start, start + width * height * 4)), width, height);
      } finally {
        pdf.FPDFBitmap_Destroy(bitmap);
        pdf.FPDF_ClosePage(page);
      }
    },
    async close() {
      pdf.FPDF_CloseDocument(doc);
      free(at);
    },
  };
}
