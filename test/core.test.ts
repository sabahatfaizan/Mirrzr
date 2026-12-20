import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../src/score.ts';
import { mergeSets, parseJson, toPicks, toSets } from '../src/extract.ts';

test('scoring', () => {
  assert.deepEqual(score({ 1: 'A', 2: 'B', 3: 'C' }, { 1: 'A', 2: 'C', 3: null }, 3), { correct: 1, incorrect: 1, skipped: 1, accuracy: 33 });
  assert.throws(() => score({ 1: 'A' }, {}, 2));
});
test('reads fenced JSON with several keys and flags gaps', () => {
  const sets = toSets(parseJson('```json\n{"exams":[{"board":"Dhaka","subject":"ICT","key":{"1":"A","3":"B","4":"E"}},{"key":{}}]}\n```'), 'x', 'My School');
  assert.equal(sets.length, 1);
  assert.deepEqual([sets[0].board, sets[0].school, sets[0].total, sets[0].missing], ['Dhaka', 'My School', 3, [2]]);
});
test('subject typed by the user fills in when the file does not name one', () => {
  const [s] = toSets({ exams: [{ key: { 1: 'A' } }, { subject: 'Physics', key: { 1: 'B' } }] }, 'Dhaka', '', 'ICT') ;
  assert.equal(s.subject, 'ICT');
  assert.equal(s.title, 'ICT');
  assert.equal(toSets({ exams: [{ subject: 'Physics', key: { 1: 'B' } }] }, '', '', 'ICT')[0].subject, 'Physics');
});
test('missing or invalid sheet answers are unclear', () => {
  assert.deepEqual(toPicks({ answers: { 1: 'A', 2: null, 3: 'Z' }, unclear: ['1'] }, 4), { picks: { 1: null, 2: null, 3: null, 4: null }, unclear: [1, 3, 4] });
});

test('a key that runs over two pages becomes one key, other exams stay apart', () => {
  const p1 = toSets({ exams: [{ board: 'Dhaka Board', subject: 'ICT', year: '2026', key: { 1: 'A', 2: 'B' } }, { board: 'Sylhet Board', subject: 'ICT', key: { 1: 'D' } }] });
  const p2 = toSets({ exams: [{ board: 'dhaka  board', subject: 'ICT', year: '2026', key: { 3: 'C', 4: 'D' } }] });
  const merged = mergeSets([...p1, ...p2]);
  assert.equal(merged.length, 2);
  const dhaka = merged.find(m => m.board === 'Dhaka Board')!;
  assert.deepEqual([dhaka.total, dhaka.missing], [4, []]);
});

test('normalises Bengali and numeric options in scanned answer grids', () => {
  const [s] = toSets({ exams: [{ board: 'Cumilla Board', year: '2024', key: { 1: 'ক', 2: 'খ', 3: 'গ', 4: 'ঘ', 5: '১', 6: '২', 7: '৩', 8: '৪' } }] });
  assert.deepEqual(s.key, { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A', 6: 'B', 7: 'C', 8: 'D' });
  assert.deepEqual(s.missing, []);
});
test('normalises Bengali options in scanned student picks', () => {
  assert.deepEqual(toPicks({ answers: { 1: 'ক', 2: 'খ', 3: 'গ', 4: 'ঘ', 5: '৩' }, unclear: [] }, 5),
    { picks: { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'C' }, unclear: [] });
});
