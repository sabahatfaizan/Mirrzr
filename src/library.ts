// The paper library: every paper the app knows, with its answers. The owner writes library/library.json by hand;
// students never type answers in. No app imports here, so all of it is unit tested.
import type { Key } from './score.ts';
import { normaliseLetter } from './extract.ts';

export const LEVELS = ['SSC', 'HSC'] as const;
export type Level = (typeof LEVELS)[number];
export type Paper = { code: string; level: Level; board: string; school: string; subject: string; year: string; title: string; total: number; key: Key };
export type Library = { updated: string; papers: Paper[] };
/** What the AI read from the top of a paper. Every field may be empty. */
export type Heading = { code: string; level: string; board: string; school: string; subject: string; year: string };

const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';
const digits = (s: string) => s.replace(/[০-৯]/g, d => String(BENGALI_DIGITS.indexOf(d)));
const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** Codes match without caring about case, spaces, dashes or Bengali digits: "ssc dhk 24 ban1" = "SSC-DHK-24-BAN1". */
export const normCode = (s: unknown) => digits(text(s)).toUpperCase().replace(/[^A-Z0-9]/g, '');
const words = (s: unknown) => digits(text(s)).toLowerCase().replace(/\bboard\b/g, ' ').replace(/[^a-z0-9\u0980-\u09ff]+/g, ' ').trim();

/**
 * A key can be written as a string of letters ("BCDA…", Bengali ক খ গ ঘ also work), a list, or an object {"1":"B"}.
 * Anything that is not A–D is an error, never a guess.
 */
export function parseKey(raw: unknown): { key: Key; error?: string } {
  const key: Key = {};
  const fail = (error: string) => ({ key: {} as Key, error });
  let list: unknown[];
  if (typeof raw === 'string') list = [...raw.replace(/[\s,;|]+/g, '')];
  else if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === 'object') {
    for (const [q, a] of Object.entries(raw)) {
      const n = Number(q);
      const letter = normaliseLetter(a);
      if (!Number.isInteger(n) || n < 1 || n > 200) return fail(`question number "${q}" is not valid`);
      if (!letter) return fail(`the answer for question ${q} is "${String(a)}", not A, B, C or D`);
      key[n] = letter;
    }
    const total = Math.max(0, ...Object.keys(key).map(Number));
    const gaps = Array.from({ length: total }, (_, i) => i + 1).filter(q => !key[q]);
    return gaps.length ? fail(`there is no answer for question ${gaps.join(', ')}`) : { key };
  } else return fail('"key" must be a string like "BCDA…", a list, or an object like {"1":"B"}');
  for (let i = 0; i < list.length; i++) {
    const letter = normaliseLetter(list[i]);
    if (!letter) return fail(`answer number ${i + 1} is "${String(list[i])}", not A, B, C or D`);
    key[i + 1] = letter;
  }
  return { key };
}

/** Reads library.json. Good papers are kept, bad ones are skipped and explained in `errors`. */
export function parseLibrary(json: unknown): { library: Library; errors: string[] } {
  const root = (json && typeof json === 'object' ? json : {}) as { updated?: unknown; papers?: unknown };
  const library: Library = { updated: text(root.updated), papers: [] };
  const errors: string[] = [];
  if (!Array.isArray(root.papers)) return { library, errors: ['The file needs a "papers" list.'] };
  const seen = new Map<string, string>();
  root.papers.forEach((raw: any, i: number) => {
    const code = text(raw?.code);
    const bad = (m: string): void => { errors.push(`Paper ${code || `#${i + 1}`}: ${m}`); };
    const n = normCode(code);
    if (!n) return bad('needs a "code" made of letters and numbers, for example SSC-DHK-24-BAN1.');
    if (seen.has(n)) return bad(`the code is already used by ${seen.get(n)} (codes ignore case, spaces and dashes).`);
    const level = text(raw?.level).toUpperCase();
    if (!(LEVELS as readonly string[]).includes(level)) return bad(`"level" must be one of ${LEVELS.join(', ')}.`);
    const subject = text(raw?.subject);
    if (!subject) return bad('needs a "subject".');
    const { key, error } = parseKey(raw?.key);
    if (error) return bad(error);
    const total = Object.keys(key).length;
    if (total < 1 || total > 200) return bad('needs between 1 and 200 answers.');
    if (raw?.total !== undefined && Number(raw.total) !== total) return bad(`"total" says ${text(raw.total)} but the key has ${total} answers.`);
    seen.set(n, code);
    const year = text(raw?.year);
    library.papers.push({
      code, level: level as Level, board: text(raw?.board), school: text(raw?.school), subject, year,
      title: text(raw?.title) || [level, subject, year].filter(Boolean).join(' '), total, key,
    });
  });
  return { library, errors };
}

/** Papers from the downloaded file replace bundled papers that have the same code. */
export function mergeLibraries(base: Library, extra?: Library): Library {
  if (!extra) return base;
  const out = new Map(base.papers.map(p => [normCode(p.code), p]));
  for (const p of extra.papers) out.set(normCode(p.code), p);
  return { updated: extra.updated || base.updated, papers: [...out.values()] };
}

export const findByCode = (papers: Paper[], code: string) => {
  const n = normCode(code);
  return n ? papers.find(p => normCode(p.code) === n) : undefined;
};

export function toHeading(json: any): Heading {
  return { code: text(json?.code), level: text(json?.level).toUpperCase(), board: text(json?.board), school: text(json?.school), subject: text(json?.subject), year: text(json?.year) };
}

/**
 * Finds papers that fit a printed heading when there is no code. The subject must match. Year, board and school
 * raise the score when they agree and remove the paper when they clearly disagree. Only the chosen level is searched.
 * The student always confirms the result, so a near miss never grades against the wrong key.
 */
export function matchHeading(papers: Paper[], level: string, h: Partial<Heading>): Paper[] {
  const subject = words(h.subject);
  if (!subject) return [];
  const year = words(h.year), board = words(h.board), school = words(h.school);
  return papers
    .filter(p => p.level === level && words(p.subject) === subject)
    .map(p => {
      let s = 3;
      if (year && p.year) s += year === words(p.year) ? 2 : -3;
      if (board && p.board) s += board === words(p.board) ? 2 : -3;
      if (school && p.school) s += words(p.school).includes(school) || school.includes(words(p.school)) ? 2 : -1;
      return { p, s };
    })
    .filter(x => x.s >= 3)
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map(x => x.p);
}

/** A starting code for a paper being added to the library, for example SSC-CUM-24-B1P. The owner can change it. */
export const suggestCode = (p: { level?: string; board?: string; subject?: string; year?: string }) =>
  [p.level || 'SSC', words(p.board).replace(/ /g, '').slice(0, 3).toUpperCase(), text(p.year).slice(-2),
    words(p.subject).split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase()].filter(Boolean).join('-');
