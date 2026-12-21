import * as SecureStore from 'expo-secure-store';
import bundled from '../library/library.json';
import { readLibraryCache, writeLibraryCache } from './db';
import { LEVELS, mergeLibraries, parseLibrary, type Level, type Library } from './library.ts';
import { SERVER } from './config';

// The paper library = the file shipped inside the app + the newest copy downloaded from GitHub (kept for offline use).
// The owner edits library/library.json on GitHub; phones pick the change up the next time the app opens.
export const LIBRARY_URL = 'https://raw.githubusercontent.com/sabahatfaizan/Mirrzr/main/library/library.json';

export const getLevel = (): Level | '' => {
  const v = SecureStore.getItem('level') ?? '';
  return (LEVELS as readonly string[]).includes(v) ? (v as Level) : '';
};
export const setLevel = (l: Level) => SecureStore.setItem('level', l);

/** Creator tools (scanning or pasting keys, exporting them as library entries) stay hidden until switched on in Settings. */
export const isCreator = () => SecureStore.getItem('creator') === '1';
export const setCreator = (on: boolean) => SecureStore.setItem('creator', on ? '1' : '0');

const shipped = parseLibrary(bundled as unknown).library;
let current: Library | null = null;

export function getLibrary(): Library {
  if (!current) {
    let downloaded: Library | undefined;
    try { const raw = readLibraryCache(); if (raw) downloaded = parseLibrary(JSON.parse(raw)).library; } catch { /* a damaged copy is ignored */ }
    current = mergeLibraries(shipped, downloaded);
  }
  return current;
}

/** Downloads the newest library file. Papers with mistakes are skipped; if the whole file is unreadable nothing changes. */
export async function refreshLibrary(): Promise<{ papers: number; skipped: number }> {
  const server = SERVER.trim().replace(/\\/+$/, '');
  const url = server ? `${server}/library?t=${Date.now()}` : `${LIBRARY_URL}?t=${Date.now()}`;
  const res = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } }).catch(() => { throw new Error('No connection. The library updates when you are online.'); });
  if (!res.ok) throw new Error(`Could not download the library (${res.status}).`);
  const raw = await res.text();
  let parsed: ReturnType<typeof parseLibrary>;
  try { parsed = parseLibrary(JSON.parse(raw)); } catch { throw new Error('The library file on GitHub is not valid JSON.'); }
  if (!parsed.library.papers.length && parsed.errors.length) throw new Error(parsed.errors[0]);
  writeLibraryCache(raw);
  current = null;
  return { papers: getLibrary().papers.length, skipped: parsed.errors.length };
}
