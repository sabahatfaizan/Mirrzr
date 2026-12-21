import { T, Title, c } from '../ui';
import PaperList from '../PaperList';
import { getLevel, getLibrary } from '../libraryStore';
import type { Paper } from '../library.ts';

/** Every paper in the library for the student's level. Tapping one starts a scan for it. */
export default function Papers({ pick }: { pick: (p: Paper) => void }) {
  const level = getLevel();
  return (
    <>
      <Title>{`${level} papers`}</Title>
      <T center color={c.dim} size={12}>Each paper has a code. Type the code when you scan and the answers are found for you.</T>
      <PaperList papers={getLibrary().papers.filter(p => p.level === level)} onPick={pick} empty={`No ${level} papers have been added yet. Check back soon.`} />
    </>
  );
}
