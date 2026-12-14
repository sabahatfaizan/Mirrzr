import type { Key, Letter } from './parseKey.ts';

export type Status = 'correct' | 'incorrect' | 'skipped';

export const status = (picked: Letter | null | undefined, answer: Letter): Status =>
  picked == null ? 'skipped' : picked === answer ? 'correct' : 'incorrect';

export function score(key: Key, picks: Record<number, Letter | null>, totalQ: number, marksPerQ = 1) {
  const counts = { correct: 0, incorrect: 0, skipped: 0 };
  for (let q = 1; q <= totalQ; q++) {
    if (!key[q]) throw new Error(`No key for question ${q}`);
    counts[status(picks[q], key[q])]++;
  }
  return {
    ...counts,
    score: counts.correct * marksPerQ,
    accuracy: totalQ ? Math.round((counts.correct / totalQ) * 100) : 0,
  };
}
