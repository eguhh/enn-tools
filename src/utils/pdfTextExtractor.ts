import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedPdfLine {
  text: string;
  fontSize: number;
}

export interface ExtractedPdfPage {
  pageNumber: number;
  lines: ExtractedPdfLine[];
  plainText: string;
}

export async function extractPdfPages(file: File, maxPages?: number): Promise<{
  totalPages: number;
  pages: ExtractedPdfPage[];
  fullText: string;
}> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const limit = maxPages ? Math.min(pdf.numPages, maxPages) : pdf.numPages;
  const pages: ExtractedPdfPage[] = [];

  for (let p = 1; p <= limit; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Group text items by approximate Y coordinate to reconstruct lines
    const lineMap = new Map<number, Array<{ x: number; str: string; h: number }>>();

    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const transform = item.transform as number[];
      const x = transform[4] ?? 0;
      const y = Math.round((transform[5] ?? 0) / 3) * 3;
      const h = Math.abs(transform[3] ?? transform[0] ?? 12);

      const bucket = lineMap.get(y) ?? [];
      bucket.push({ x, str: item.str, h });
      lineMap.set(y, bucket);
    }

    const sortedYs = [...lineMap.keys()].sort((a, b) => b - a);
    const lines: ExtractedPdfLine[] = [];

    for (const y of sortedYs) {
      const tokens = (lineMap.get(y) ?? []).sort((a, b) => a.x - b.x);
      const text = tokens
        .map((t) => t.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) continue;
      const avgFontSize = tokens.reduce((acc, t) => acc + t.h, 0) / tokens.length;
      lines.push({ text, fontSize: avgFontSize });
    }

    pages.push({
      pageNumber: p,
      lines,
      plainText: lines.map((l) => l.text).join('\n'),
    });
  }

  return {
    totalPages: pdf.numPages,
    pages,
    fullText: pages.map((pg) => `[Halaman ${pg.pageNumber}]\n${pg.plainText}`).join('\n\n'),
  };
}
