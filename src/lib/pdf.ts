import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Client-side text extraction from a downloaded TN SSLC question paper. */
export async function extractPdfText(file: File): Promise<string> {
  const data = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data }).promise;
  let out = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    for (const item of content.items as any[]) {
      out += item.str + (item.hasEOL ? '\n' : ' ');
    }
    out += '\n';
  }
  return out;
}

const NUMBERED = /^(?:Q\.?\s*)?\d{1,3}[.)]\s+/i;

/** Splits raw text into questions using numbering such as "1.", "12)", "Q.28". */
export function splitQuestions(text: string): string[] {
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const line of lines) {
    if (NUMBERED.test(line)) {
      if (cur) out.push(cur.trim());
      cur = line.replace(NUMBERED, '');
    } else {
      cur += ' ' + line;
    }
  }
  if (cur) out.push(cur.trim());
  return out.filter((q) => q.length > 8);
}
