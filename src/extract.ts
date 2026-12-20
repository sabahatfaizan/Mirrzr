// Turns the AI's replies into data we can trust. No app imports, so it is unit tested.
import type { Key, Letter, Picks } from './score.ts';

const isLetter = (v: unknown): v is Letter => v === 'A' || v === 'B' || v === 'C' || v === 'D';

export function parseJson(text: string): any {
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}

export type FoundSet = { board: string; school: string; subject: string; year: string; title: string; total: number; key: Key; missing: number[] };

export function toSets(json: any, board = '', school = '', subject = ''): FoundSet[] {
  const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
  return (Array.isArray(json?.exams) ? json.exams : []).map((e: any): FoundSet => {
    const key: Key = {};
    for (const [q, a] of Object.entries(e?.key ?? {})) {
      const n = Number(q);
      if (Number.isInteger(n) && n >= 1 && n <= 200 && isLetter(a)) key[n] = a;
    }
    const total = Math.max(0, ...Object.keys(key).map(Number));
    const missing = Array.from({ length: total }, (_, i) => i + 1).filter(q => !key[q]);
    return {
      board: text(e?.board) || board.trim(), school: text(e?.school) || school.trim(),
      subject: text(e?.subject) || subject.trim(), year: text(e?.year), title: text(e?.title) || text(e?.subject) || subject.trim() || 'Answer key',
      total, key, missing,
    };
  }).filter((s: FoundSet) => s.total > 0);
}

export function toPicks(json: any, total: number) {
  const picks: Picks = {};
  const unclear: number[] = [];
  for (let q = 1; q <= total; q++) {
    const a = json?.answers?.[q];
    const flagged = json?.unclear?.map(Number).includes(q) || (a !== null && !isLetter(a));
    picks[q] = flagged ? null : a;
    if (flagged) unclear.push(q);
  }
  return { picks, unclear };
}

const identity = (s: FoundSet) => [s.board, s.school, s.subject, s.year, s.title].map(x => x.toLowerCase().replace(/\s+/g, ' ').trim()).join('|');

/** Keys read from different pages that belong to the same exam become one key. Later pages win on a clash. */
export function mergeSets(sets: FoundSet[]): FoundSet[] {
  const out = new Map<string, FoundSet>();
  for (const s of sets) {
    const id = identity(s);
    const have = out.get(id);
    if (!have) { out.set(id, { ...s, key: { ...s.key } }); continue; }
    have.key = { ...have.key, ...s.key };
    have.total = Math.max(0, ...Object.keys(have.key).map(Number));
    have.missing = Array.from({ length: have.total }, (_, i) => i + 1).filter(q => !have.key[q]);
  }
  return [...out.values()];
}
