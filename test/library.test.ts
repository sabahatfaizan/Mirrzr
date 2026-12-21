import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findByCode, matchHeading, mergeLibraries, normCode, parseKey, parseLibrary, suggestCode, toHeading } from '../src/library.ts';
import { mergeReadings } from '../src/extract.ts';

const paper = (over: Record<string, unknown> = {}) => ({ code: 'SSC-DHK-24-BAN1', level: 'ssc', board: 'Dhaka Board', subject: 'Bangla 1st Paper', year: '2024', key: 'BCDA', ...over });

test('the real library file is valid (this fails the build if library.json has a mistake)', () => {
  const { errors } = parseLibrary(JSON.parse(readFileSync('library/library.json', 'utf8')));
  assert.deepEqual(errors, []);
});

test('a key can be a string, a list or an object, in English or Bengali', () => {
  assert.deepEqual(parseKey('B C, D\nA').key, { 1: 'B', 2: 'C', 3: 'D', 4: 'A' });
  assert.deepEqual(parseKey('খগকঘ').key, { 1: 'B', 2: 'C', 3: 'A', 4: 'D' });
  assert.deepEqual(parseKey(['a', 'B']).key, { 1: 'A', 2: 'B' });
  assert.deepEqual(parseKey({ 1: 'B', 2: 'ঘ' }).key, { 1: 'B', 2: 'D' });
});

test('a key with a wrong letter or a gap is refused, never guessed', () => {
  assert.match(parseKey('BCXA').error!, /answer number 3 is "X"/);
  assert.match(parseKey('1-B 2-C').error!, /not A, B, C or D/);
  assert.match(parseKey({ 1: 'A', 3: 'B' }).error!, /no answer for question 2/);
  assert.ok(parseKey(42).error);
});

test('library parsing keeps good papers and explains bad ones', () => {
  const { library, errors } = parseLibrary({ papers: [
    paper(),
    paper({ code: 'ssc dhk 24 ban1' }),            // same code once case, spaces and dashes are ignored
    paper({ code: 'X1', level: 'jsc' }),
    paper({ code: 'X2', key: 'BCQ' }),
    paper({ code: 'X3', subject: '' }),
    paper({ code: 'X4', total: 9 }),
    paper({ code: '' }),
    paper({ code: 'HSC-1', level: 'HSC', key: { 1: 'A', 2: 'B' }, total: 2, title: 'Mock test' }),
  ] });
  assert.deepEqual(library.papers.map(p => p.code), ['SSC-DHK-24-BAN1', 'HSC-1']);
  assert.equal(errors.length, 6);
  assert.match(errors[0], /already used by SSC-DHK-24-BAN1/);
  assert.match(errors[2], /answer number 3 is "Q"/);
  assert.match(errors[4], /"total" says 9 but the key has 4/);
  const [first, second] = library.papers;
  assert.deepEqual([first.level, first.total, first.title, second.title], ['SSC', 4, 'SSC Bangla 1st Paper 2024', 'Mock test']);
  assert.ok(parseLibrary({}).errors.length);
  assert.ok(parseLibrary(null).errors.length);
});

test('codes match whatever the case, spacing or dashes', () => {
  const { library } = parseLibrary({ papers: [paper()] });
  assert.equal(normCode(' ssc-dhk 24 ban1 '), 'SSCDHK24BAN1');
  assert.equal(findByCode(library.papers, 'ssc dhk 24 ban1')?.code, 'SSC-DHK-24-BAN1');
  assert.equal(findByCode(library.papers, 'SSC-DHK-24-BAN2'), undefined);
  assert.equal(findByCode(library.papers, '  - '), undefined);
});

test('a heading finds the right paper in the chosen level only', () => {
  const { library } = parseLibrary({ papers: [
    paper(),
    paper({ code: 'B25', year: '2025' }),
    paper({ code: 'SYL24', board: 'Sylhet Board' }),
    paper({ code: 'SCH', board: '', year: '', school: 'Notre Dame College' }),
    paper({ code: 'H1', level: 'HSC' }),
    paper({ code: 'ICT24', subject: 'ICT' }),
  ] });
  const find = (h: object, level = 'SSC') => matchHeading(library.papers, level, h).map(p => p.code);
  assert.deepEqual(find({ subject: 'Bangla 1st Paper', board: 'Dhaka', year: '2024' }), ['SSC-DHK-24-BAN1', 'SCH']);
  assert.deepEqual(find({ subject: 'bangla 1st paper', board: 'Sylhet Board', year: '2024' }), ['SYL24', 'SCH']);
  assert.deepEqual(find({ subject: 'Bangla 1st Paper', school: 'notre dame' })[0], 'SCH');
  assert.deepEqual(find({ subject: 'Bangla 1st Paper', board: 'Dhaka', year: '2024' }, 'HSC'), ['H1']);
  assert.deepEqual(find({ board: 'Dhaka' }), []);
  assert.deepEqual(find({ subject: 'Physics' }), []);
});

test('downloaded papers replace bundled ones with the same code', () => {
  const a = parseLibrary({ updated: '1', papers: [paper(), paper({ code: 'KEEP' })] }).library;
  const b = parseLibrary({ updated: '2', papers: [paper({ key: 'DDDD' }), paper({ code: 'NEW' })] }).library;
  const m = mergeLibraries(a, b);
  assert.deepEqual(m.papers.map(p => p.code), ['SSC-DHK-24-BAN1', 'KEEP', 'NEW']);
  assert.equal(m.papers[0].key[1], 'D');
  assert.equal(m.updated, '2');
  assert.equal(mergeLibraries(a), a);
});

test('heading JSON from the AI is cleaned up', () => {
  assert.deepEqual(toHeading({ code: ' A-1 ', level: 'ssc', year: 2024, subject: null }), { code: 'A-1', level: 'SSC', board: '', school: '', subject: '', year: '2024' });
  assert.deepEqual(toHeading(undefined), { code: '', level: '', board: '', school: '', subject: '', year: '' });
});

test('suggested codes are short and readable', () => {
  assert.equal(suggestCode({ level: 'SSC', board: 'Cumilla Board', year: '2024', subject: 'Bangla 1st Paper' }), 'SSC-CUM-24-B1P');
  assert.equal(suggestCode({ subject: 'ICT' }), 'SSC-I');
});

test('two readings of a sheet: only answers both agree on are kept', () => {
  const a = { picks: { 1: 'A', 2: 'B', 3: null, 4: 'C', 5: null }, unclear: [5] } as const;
  const b = { picks: { 1: 'A', 2: 'C', 3: null, 4: null, 5: null }, unclear: [] } as const;
  const r = mergeReadings({ picks: { ...a.picks }, unclear: [...a.unclear] }, { picks: { ...b.picks }, unclear: [...b.unclear] }, 5);
  assert.deepEqual(r.picks, { 1: 'A', 2: null, 3: null, 4: null, 5: null });
  assert.deepEqual(r.unclear, [2, 4, 5]);
  assert.equal(r.agreed, 2);
});
