export type Letter = 'A' | 'B' | 'C' | 'D';
export type Key = Record<number, Letter>;

const MAP: Record<string, Letter> = {
  a: 'A', b: 'B', c: 'C', d: 'D',
  'ক': 'A', 'খ': 'B', 'গ': 'C', 'ঘ': 'D',
  '1': 'A', '2': 'B', '3': 'C', '4': 'D',
};

export const toAsciiDigits = (s: string) =>
  s.replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09e6));

// A separator or space is required between number and answer, so "13" is never read as 1 -> C.
// The answer must not run into another letter or digit, so "1 and" is not read as 1 -> A.
const PAIR = /(?<![\p{L}\p{N}])(\d{1,3})(?:\s*[.\-–:)=]\s*|\s+|(?=\())\(?\s*([A-Da-dকখগঘ1-4])(?![\p{L}\p{M}\p{N}])/gu;

export function parseKey(text: string): { key: Key; conflicts: number[] } {
  const key: Key = {};
  const conflicts = new Set<number>();
  for (const [, n, raw] of toAsciiDigits(text).matchAll(PAIR)) {
    const q = Number(n);
    const letter = MAP[raw.toLowerCase()];
    if (q < 1) continue;
    if (key[q] && key[q] !== letter) conflicts.add(q);
    key[q] = letter;
  }
  return { key, conflicts: [...conflicts] };
}
