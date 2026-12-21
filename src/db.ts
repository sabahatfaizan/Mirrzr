import * as SQLite from 'expo-sqlite';
import type { FoundSet } from './extract.ts';
import type { Key, Letter, Picks } from './score.ts';
import { suggestCode, type Paper } from './library.ts';

export type Exam = { id: number; board: string; school: string; subject: string; year: string; title: string; total: number; code?: string | null };
export type Attempt = Exam & { attemptId: number; takenAt: string; correct: number };

const db = SQLite.openDatabaseSync('mcqgrader2.db');
db.execSync(`
  CREATE TABLE IF NOT EXISTS exams(id INTEGER PRIMARY KEY, board TEXT, school TEXT, subject TEXT, year TEXT, title TEXT, total INTEGER, key TEXT);
  CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY, exam_id INTEGER, taken_at TEXT, correct INTEGER, picks TEXT, unclear TEXT);
  CREATE TABLE IF NOT EXISTS library_cache(id INTEGER PRIMARY KEY, json TEXT);
`);
// Phones that already have the app: add the paper code column once.
if (!db.getAllSync<{ name: string }>('PRAGMA table_info(exams)').some(col => col.name === 'code')) db.execSync('ALTER TABLE exams ADD COLUMN code TEXT');

export const listExams = () => db.getAllSync<Exam>('SELECT id,board,school,subject,year,title,total,code FROM exams ORDER BY id DESC');

/** The last library file downloaded from GitHub, kept so the library works offline. */
export const readLibraryCache = () => db.getFirstSync<{ json: string }>('SELECT json FROM library_cache WHERE id=1')?.json ?? null;
export const writeLibraryCache = (json: string) => db.runSync('INSERT OR REPLACE INTO library_cache(id,json) VALUES(1,?)', [json]);

/**
 * Makes sure a library paper has a row, so results can point at it. The row is refreshed from the library every time,
 * so a corrected answer key in the library also corrects old results.
 */
export function ensureExam(p: Paper): Exam {
  const key = JSON.stringify(p.key);
  const have = db.getFirstSync<{ id: number }>('SELECT id FROM exams WHERE code=?', [p.code]);
  if (have) {
    db.runSync('UPDATE exams SET board=?,school=?,subject=?,year=?,title=?,total=?,key=? WHERE id=?', [p.board, p.school, p.subject, p.year, p.title, p.total, key, have.id]);
  } else {
    db.runSync('INSERT INTO exams(board,school,subject,year,title,total,key,code) VALUES(?,?,?,?,?,?,?,?)', [p.board, p.school, p.subject, p.year, p.title, p.total, key, p.code]);
  }
  const id = have?.id ?? (db.getFirstSync<{ id: number }>('SELECT id FROM exams WHERE code=?', [p.code])!.id);
  return { id, board: p.board, school: p.school, subject: p.subject, year: p.year, title: p.title, total: p.total, code: p.code };
}
export const getKey = (id: number): Key => JSON.parse(db.getFirstSync<{ key: string }>('SELECT key FROM exams WHERE id=?', [id])!.key);
const same = (a: string, b: string) => a.toLowerCase().replace(/\s+/g, ' ').trim() === b.toLowerCase().replace(/\s+/g, ' ').trim();

/** Saves keys into the library. A key for an exam already in the library replaces it (results are kept), so scanning a page twice never makes duplicates. */
export function saveSets(sets: FoundSet[]) {
  let added = 0;
  let updated = 0;
  db.withTransactionSync(() => {
    const all = db.getAllSync<Exam>('SELECT id,board,school,subject,year,title,total FROM exams WHERE code IS NULL');
    for (const s of sets) {
      const hit = all.find(e => same(e.board, s.board) && same(e.school, s.school) && same(e.subject, s.subject) && same(e.year, s.year) && same(e.title, s.title));
      if (hit) {
        db.runSync('UPDATE exams SET total=?, key=? WHERE id=?', [s.total, JSON.stringify(s.key), hit.id]);
        updated++;
      } else {
        db.runSync('INSERT INTO exams(board,school,subject,year,title,total,key) VALUES(?,?,?,?,?,?,?)', [s.board, s.school, s.subject, s.year, s.title, s.total, JSON.stringify(s.key)]);
        added++;
      }
    }
  });
  return { added, updated };
}
/** The whole library as plain data, for backup. */
export const exportLibrary = () => ({
  app: 'mcq-grader', version: 1,
  exams: db.getAllSync<Exam & { key: string }>('SELECT * FROM exams WHERE code IS NULL ORDER BY board, subject, year, title').map(e => ({ board: e.board, school: e.school, subject: e.subject, year: e.year, title: e.title, total: e.total, key: JSON.parse(e.key) })),
});
/** Keys scanned or pasted on this phone, written in the library file format so the owner can add them to library.json. */
export function exportAsLibrary() {
  const used = new Set<string>();
  const papers = db.getAllSync<Exam & { key: string }>('SELECT * FROM exams WHERE code IS NULL ORDER BY board, subject, year, title').map(e => {
    const base = suggestCode(e);
    let code = base;
    for (let n = 2; used.has(code); n++) code = `${base}-${n}`;
    used.add(code);
    const key = JSON.parse(e.key) as Key;
    return { code, level: 'SSC', board: e.board, school: e.school, subject: e.subject, year: e.year, title: e.title, total: e.total,
      key: Array.from({ length: e.total }, (_, i) => key[i + 1] ?? '?').join('') };
  });
  return { version: 1, updated: new Date().toISOString().slice(0, 10), papers };
}
export function deleteExam(id: number) {
  db.runSync('DELETE FROM attempts WHERE exam_id=?', [id]);
  db.runSync('DELETE FROM exams WHERE id=?', [id]);
}
export const saveAttempt = (examId: number, correct: number, picks: Picks, unclear: number[]) =>
  db.runSync('INSERT INTO attempts(exam_id,taken_at,correct,picks,unclear) VALUES(?,?,?,?,?)',
    [examId, new Date().toISOString(), correct, JSON.stringify(picks), JSON.stringify(unclear)]).lastInsertRowId;
export const listAttempts = () => db.getAllSync<Attempt>(
  `SELECT e.id,e.board,e.school,e.subject,e.year,e.title,e.total,a.id attemptId,a.taken_at takenAt,a.correct
   FROM attempts a JOIN exams e ON e.id=a.exam_id ORDER BY a.id DESC`);
export function getAttempt(id: number) {
  const r = db.getFirstSync<{ picks: string; unclear: string; taken_at: string }>('SELECT picks,unclear,taken_at FROM attempts WHERE id=?', [id])!;
  return { picks: JSON.parse(r.picks) as Record<number, Letter | null>, unclear: JSON.parse(r.unclear) as number[], takenAt: r.taken_at };
}
