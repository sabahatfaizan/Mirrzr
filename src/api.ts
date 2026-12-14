import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { getSetting, setSetting, type Picks } from './db';
import type { Key, Letter } from './parseKey.ts';

/** Takes or chooses a photo and returns it as base64 JPEG, longest side 1800 px. */
export async function getPhoto(fromCamera: boolean): Promise<string | null> {
  if (fromCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Camera permission is off.');
  const res = fromCamera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (res.canceled) return null;
  const { uri, width, height } = res.assets[0];
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1800) ctx.resize(width > height ? { width: 1800 } : { height: 1800 });
  const out = await (await ctx.renderAsync()).saveAsync({ compress: 0.85, format: SaveFormat.JPEG, base64: true });
  return out.base64 ?? null;
}

function deviceId() {
  let id = getSetting('device');
  if (!id) setSetting('device', (id = Math.random().toString(36).slice(2)));
  return id;
}

async function call(body: object) {
  const url = getSetting('url');
  if (!url) throw new Error('Add your scanning server address in Settings first.');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-app-token': getSetting('token'), 'x-device-id': deviceId() },
    body: JSON.stringify(body),
  }).catch(() => { throw new Error('Scanning needs internet. Check your connection.'); });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Server error ${res.status}`);
  return json;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export async function readSheet(images: string[], totalQ: number) {
  const json = await call({ mode: 'sheet', images, totalQ });
  const picks: Picks = {};
  const unclear: number[] = [];
  for (let q = 1; q <= totalQ; q++) {
    const a = json.answers?.[q];
    const flagged = json.unclear?.includes(q) || (a != null && !LETTERS.includes(a)) || a === undefined;
    picks[q] = flagged ? null : (a as Letter | null);
    if (flagged) unclear.push(q);
  }
  return { picks, unclear };
}

export async function pickPdf(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
  if (res.canceled) return null;
  if ((res.assets[0].size ?? 0) > 4_000_000) throw new Error('That PDF is over 4 MB. Export only the answer key page.');
  return new File(res.assets[0].uri).base64();
}

export type Message = { role: 'user' | 'assistant'; text: string };
export async function ask(context: { q: number; picked: string; answer: string }, messages: Message[], images: string[]): Promise<string> {
  return (await call({ mode: 'ask', context, messages, images })).reply;
}

export async function readKey(source: { images: string[] } | { pdf: string }): Promise<Key> {
  const json = await call({ mode: 'key', ...source });
  const key: Key = {};
  for (const [q, a] of Object.entries(json.key ?? {})) if (Number(q) > 0 && LETTERS.includes(a as string)) key[Number(q)] = a as Letter;
  return key;
}
