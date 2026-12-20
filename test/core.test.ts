import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../src/score.ts';
import { parseJson, toPicks, toSets } from '../src/extract.ts';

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
