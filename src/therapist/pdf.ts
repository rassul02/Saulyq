/// <reference types="vite/client" />

import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { extractLabValues } from './labs';

GlobalWorkerOptions.workerSrc = pdfWorker;

export async function readLabPdf(file: File) {
  const task = getDocument({ data: await file.arrayBuffer(), enableXfa: false });
  try {
    const doc = await task.promise;
    if (doc.numPages > 20) throw new Error('page-limit');
    const lines: string[] = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      const rows: Array<{ y: number; cells: Array<{ x: number; text: string }> }> = [];
      const items = content.items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
      items.sort((a, b) => b.transform[5] - a.transform[5]);
      for (const item of items) {
        const y = item.transform[5];
        let row = rows.at(-1);
        if (!row || row.y - y > 2) {
          row = { y, cells: [] };
          rows.push(row);
        }
        row.cells.push({ x: item.transform[4], text: item.str });
      }
      lines.push(...rows.map(row => row.cells.sort((a, b) => a.x - b.x).map(cell => cell.text).join(' ')));
      page.cleanup();
    }
    return { ...extractLabValues(lines), hasText: lines.length > 0 };
  } finally {
    await task.destroy();
  }
}
