import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKey } from '../src/parseKey.ts';
import { score } from '../src/score.ts';

test('accepted formats', () => {
  assert.deepEqual(parseKey('1-B 2-C').key, { 1: 'B', 2: 'C' });
  assert.deepEqual(parseKey('1.ক 2.খ').key, { 1: 'A', 2: 'B' });
  assert.deepEqual(parseKey('১. ক ১০) ঘ').key, { 1: 'A', 10: 'D' });
  assert.deepEqual(parseKey('1 a, 2 (b)').key, { 1: 'A', 2: 'B' });
  assert.deepEqual(parseKey('1-3\n2-৪').key, { 1: 'C', 2: 'D' });
});
test('does not invent answers', () => {
  assert.deepEqual(parseKey('13 2027 1 and 5 কলম').key, {});
});
test('reports conflicting duplicates', () => {
  assert.deepEqual(parseKey('1-A 1-B').conflicts, [1]);
});
test('50 answers', () => {
  const s = Array.from({ length: 50 }, (_, i) => `${i + 1}-B`).join(' ');
  assert.equal(Object.keys(parseKey(s).key).length, 50);
});
test('scoring, unclear counts as skipped', () => {
  const key = parseKey('১-ক ২-খ ৩-গ').key;
  assert.deepEqual(score(key, { 1: 'A', 2: 'C', 3: null }, 3),
    { correct: 1, incorrect: 1, skipped: 1, score: 1, accuracy: 33 });
  assert.throws(() => score(key, {}, 4));
});
