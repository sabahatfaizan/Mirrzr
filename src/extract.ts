// Turns the AI's replies into data we can trust. No app imports, so it is unit tested.
import type { Key, Letter, Picks } from './score.ts';

export const normaliseLetter = (v: unknown): Letter | undefined => {
  if (typeof v !== 'string' && typeof v !== 'number') return undefined;
  const s = String(v).trim().toUpperCase();
  const map: Record<string, Letter> = {
    A: 'A', B: 'B', C: 'C', D: 'D',
    'ক': 'A', 'খ': 'B', 'গ': 'C', 'ঘ': 'D',
    '1': 'A', '2': 'B', '3': 'C', '4': 'D',
    '১': 'A', '২': 'B', '৩': 'C', '৪': 'D',
  };
  return map[s];
};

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
      const letter = normaliseLetter(a);
      if (Number.isInteger(n) && n >= 1 && n <= 200 && letter) key[n] = letter;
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
    const flagged = json?.unclear?.map(Number).includes(q) || (a !== null && !normaliseLetter(a));
    picks[q] = flagged ? null : normaliseLetter(a) ?? null;
    if (flagged) unclear.push(q);
  }
  return { picks, unclear };
}

export type Reading = { picks: Picks; unclear: number[] };

/**
 * Joins two independent readings of the same sheet. An answer is kept only when both readings give the same answer
 * (or both see the question left blank). Anything else is left empty and marked "unclear", so the student confirms it
 * instead of a wrong guess being scored.
 */
export function mergeReadings(a: Reading, b: Reading, total: number) {
  const picks: Picks = {};
  const unclear: number[] = [];
  let agreed = 0;
  for (let q = 1; q <= total; q++) {
    const x = a.picks[q] ?? null;
    const y = b.picks[q] ?? null;
    const doubt = a.unclear.includes(q) || b.unclear.includes(q);
    if (x === y && !doubt) { picks[q] = x; agreed++; }
    else { picks[q] = null; unclear.push(q); }
  }
  return { picks, unclear, agreed };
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
