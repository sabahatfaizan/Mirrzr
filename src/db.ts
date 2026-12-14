import * as SQLite from 'expo-sqlite';
import type { Key, Letter } from './parseKey.ts';

export type Exam = { id: number; title: string; subtitle: string; subject: string; total_q: number; marks_per_q: number };
export type Picks = Record<number, Letter | null>;
export type Attempt = { id: number; exam_id: number; taken_at: string; score: number; correct: number; incorrect: number; skipped: number };

const db = SQLite.openDatabaseSync('mcq.db');
db.execSync(`
  CREATE TABLE IF NOT EXISTS exams(id INTEGER PRIMARY KEY, title TEXT, subtitle TEXT, subject TEXT, total_q INTEGER, marks_per_q REAL, created_at TEXT);
  CREATE TABLE IF NOT EXISTS keys(exam_id INTEGER, q INTEGER, answer TEXT, PRIMARY KEY(exam_id, q));
  CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY, exam_id INTEGER, taken_at TEXT, score REAL, correct INTEGER, incorrect INTEGER, skipped INTEGER);
  CREATE TABLE IF NOT EXISTS attempt_answers(attempt_id INTEGER, q INTEGER, picked TEXT, unclear INTEGER, PRIMARY KEY(attempt_id, q));
  CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY, value TEXT);
`);

export const listExams = () => db.getAllSync<Exam>('SELECT * FROM exams ORDER BY id DESC');

export function saveExam(e: Omit<Exam, 'id'>, key: Key) {
  db.withTransactionSync(() => {
    const id = db.runSync('INSERT INTO exams(title,subtitle,subject,total_q,marks_per_q,created_at) VALUES(?,?,?,?,?,?)',
      [e.title, e.subtitle, e.subject, e.total_q, e.marks_per_q, new Date().toISOString()]).lastInsertRowId;
    for (let q = 1; q <= e.total_q; q++) db.runSync('INSERT INTO keys VALUES(?,?,?)', [id, q, key[q]]);
  });
}
export function getKey(examId: number): Key {
  const key: Key = {};
  for (const r of db.getAllSync<{ q: number; answer: Letter }>('SELECT q, answer FROM keys WHERE exam_id=?', [examId])) key[r.q] = r.answer;
  return key;
}
export function saveAttempt(examId: number, r: { score: number; correct: number; incorrect: number; skipped: number }, picks: Picks, unclear: number[], id?: number) {
  let attemptId = id ?? 0;
  db.withTransactionSync(() => {
    if (id) {
      db.runSync('UPDATE attempts SET score=?, correct=?, incorrect=?, skipped=? WHERE id=?', [r.score, r.correct, r.incorrect, r.skipped, id]);
      db.runSync('DELETE FROM attempt_answers WHERE attempt_id=?', [id]);
    } else {
      attemptId = db.runSync('INSERT INTO attempts(exam_id,taken_at,score,correct,incorrect,skipped) VALUES(?,?,?,?,?,?)',
        [examId, new Date().toISOString(), r.score, r.correct, r.incorrect, r.skipped]).lastInsertRowId;
    }
    for (const [q, picked] of Object.entries(picks))
      db.runSync('INSERT INTO attempt_answers VALUES(?,?,?,?)', [attemptId, Number(q), picked, unclear.includes(Number(q)) ? 1 : 0]);
  });
  return attemptId;
}
export const listAttempts = (examId: number) => db.getAllSync<Attempt>('SELECT * FROM attempts WHERE exam_id=? ORDER BY id DESC', [examId]);
export function getAnswers(attemptId: number) {
  const picks: Picks = {};
  const unclear: number[] = [];
  for (const r of db.getAllSync<{ q: number; picked: Letter | null; unclear: number }>('SELECT * FROM attempt_answers WHERE attempt_id=?', [attemptId])) {
    picks[r.q] = r.picked;
    if (r.unclear) unclear.push(r.q);
  }
  return { picks, unclear };
}
export const weakQuestions = (examId: number) => db.getAllSync<{ q: number; misses: number }>(
  `SELECT aa.q q, COUNT(*) misses FROM attempt_answers aa JOIN attempts a ON a.id=aa.attempt_id JOIN keys k ON k.exam_id=a.exam_id AND k.q=aa.q
   WHERE a.exam_id=? AND aa.picked IS NOT NULL AND aa.picked<>k.answer GROUP BY aa.q HAVING COUNT(*)>=2 ORDER BY misses DESC`, [examId]);

export const getSetting = (name: string) => db.getFirstSync<{ value: string }>('SELECT value FROM settings WHERE name=?', [name])?.value ?? '';
export const setSetting = (name: string, value: string) => db.runSync('INSERT OR REPLACE INTO settings VALUES(?,?)', [name, value]);
