export type Letter = 'A' | 'B' | 'C' | 'D';
export type Key = Record<number, Letter>;
export type Picks = Record<number, Letter | null>;
export type Status = 'correct' | 'incorrect' | 'skipped';

export const status = (picked: Letter | null | undefined, answer: Letter): Status =>
  picked == null ? 'skipped' : picked === answer ? 'correct' : 'incorrect';

export function score(key: Key, picks: Picks, totalQ: number) {
  const counts = { correct: 0, incorrect: 0, skipped: 0 };
  for (let q = 1; q <= totalQ; q++) {
    if (!key[q]) throw new Error(`No key for question ${q}`);
    counts[status(picks[q], key[q])]++;
  }
  return { ...counts, accuracy: totalQ ? Math.round((counts.correct / totalQ) * 100) : 0 };
}
