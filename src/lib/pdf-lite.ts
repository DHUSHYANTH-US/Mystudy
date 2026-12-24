/**
 * Light-weight text helpers with no pdf.js dependency.
 * Pages import this eagerly so the ~400 kB pdf.js bundle is only downloaded
 * when someone actually imports a question paper.
 */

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
