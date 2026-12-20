import * as SQLite from 'expo-sqlite';
import type { FoundSet } from './extract.ts';
import type { Key, Letter, Picks } from './score.ts';

export type Exam = { id: number; board: string; school: string; subject: string; year: string; title: string; total: number };
export type Attempt = Exam & { attemptId: number; takenAt: string; correct: number };

const db = SQLite.openDatabaseSync('mcqgrader2.db');
db.execSync(`
  CREATE TABLE IF NOT EXISTS exams(id INTEGER PRIMARY KEY, board TEXT, school TEXT, subject TEXT, year TEXT, title TEXT, total INTEGER, key TEXT);
  CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY, exam_id INTEGER, taken_at TEXT, correct INTEGER, picks TEXT, unclear TEXT);
`);

export const listExams = () => db.getAllSync<Exam>('SELECT id,board,school,subject,year,title,total FROM exams ORDER BY id DESC');
export const getKey = (id: number): Key => JSON.parse(db.getFirstSync<{ key: string }>('SELECT key FROM exams WHERE id=?', [id])!.key);
const same = (a: string, b: string) => a.toLowerCase().replace(/\s+/g, ' ').trim() === b.toLowerCase().replace(/\s+/g, ' ').trim();

/** Saves keys into the library. A key for an exam already in the library replaces it (results are kept), so scanning a page twice never makes duplicates. */
export function saveSets(sets: FoundSet[]) {
  let added = 0;
  let updated = 0;
  db.withTransactionSync(() => {
    const all = db.getAllSync<Exam>('SELECT id,board,school,subject,year,title,total FROM exams');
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
  exams: db.getAllSync<Exam & { key: string }>('SELECT * FROM exams ORDER BY board, subject, year, title').map(e => ({ board: e.board, school: e.school, subject: e.subject, year: e.year, title: e.title, total: e.total, key: JSON.parse(e.key) })),
});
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
