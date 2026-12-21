import * as SQLite from 'expo-sqlite';
import type { Key, Letter, Picks } from './score.ts';
import type { Paper } from './library.ts';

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
export const getKey = (id: number): Key => JSON.parse(db.getFirstSync<{ key: string }>('SELECT key FROM exams WHERE id=?', [id])!.key);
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
