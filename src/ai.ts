import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as SecureStore from 'expo-secure-store';
import DocumentScanner from 'react-native-document-scanner-plugin';
import { PermissionsAndroid, Platform } from 'react-native';
import { mergeSets, parseJson, toPicks, toSets } from './extract.ts';

// Keys are typed in by the phone's owner and kept in encrypted storage. They are never in the code or the APK.
export type Provider = 'gemini' | 'openai' | 'anthropic';
export const PROVIDERS: Record<Provider, { label: string; model: string; hint: string; free: boolean }> = {
  gemini: { label: 'Google Gemini (free)', model: 'gemini-2.5-flash', hint: 'Free key at aistudio.google.com/apikey. No card needed.', free: true },
  openai: { label: 'OpenAI (ChatGPT)', model: 'gpt-4o-mini', hint: 'Key from platform.openai.com. Paid per scan, separate from a ChatGPT subscription.', free: false },
  anthropic: { label: 'Anthropic (Claude)', model: 'claude-sonnet-5-5', hint: 'Key from console.anthropic.com. Paid per scan.', free: false },
};
const store = (k: string) => SecureStore.getItem(k) ?? '';
export const getProvider = (): Provider => (store('provider') in PROVIDERS ? (store('provider') as Provider) : 'gemini');
export const setProvider = (p: Provider) => SecureStore.setItem('provider', p);
export const getApiKey = (p = getProvider()) => store(`key_${p}`);
export const setApiKey = (p: Provider, v: string) => SecureStore.setItem(`key_${p}`, v.trim());
export const getModel = (p = getProvider()) => store(`model_${p}`) || PROVIDERS[p].model;
export const setModel = (p: Provider, v: string) => SecureStore.setItem(`model_${p}`, v.trim());

type Part = { kind: 'image'; data: string } | { kind: 'pdf'; data: string } | { kind: 'text'; text: string };
const image = (data: string): Part => ({ kind: 'image', data });

async function shrink(uri: string, width?: number, height?: number, maxSide = 1800) {
  const ctx = ImageManipulator.manipulate(uri);
  let img = await ctx.renderAsync();
  width ??= img.width;
  height ??= img.height;
  if (Math.max(width, height) > maxSide) {
    ctx.resize(width > height ? { width: maxSide } : { height: maxSide });
    img = await ctx.renderAsync();
  }
  return (await img.saveAsync({ compress: 0.85, format: SaveFormat.JPEG, base64: true })).base64!;
}

export async function getPhoto(camera: boolean) {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Camera permission is off.');
  const res = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (res.canceled) return null;
  return shrink(res.assets[0].uri, res.assets[0].width, res.assets[0].height);
}

export async function pickKeyFile(): Promise<{ name: string; block: Part } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*', 'text/*'] });
  if (res.canceled) return null;
  const { uri, name, mimeType = '', size = 0 } = res.assets[0];
  if (size > 10_000_000) throw new Error('That file is over 10 MB. Split it into smaller files.');
  if (mimeType.startsWith('image/')) return { name, block: image(await shrink(uri)) };
  if (mimeType === 'application/pdf' || /\.pdf$/i.test(name)) return { name, block: { kind: 'pdf', data: await new File(uri).base64() } };
  return { name, block: { kind: 'text', text: await new File(uri).text() } };
}

const fail = (res: Response, body: any) => {
  const detail = body?.error?.message ?? body?.error ?? '';
  if (res.status === 429) return new Error('The free limit was reached. Wait a minute and try again, or use another provider in Settings.');
  if (res.status === 400 || res.status === 401 || res.status === 403) return new Error(`The AI refused the request. Check your key in Settings. ${typeof detail === 'string' ? detail.slice(0, 120) : ''}`.trim());
  return new Error(`AI error ${res.status}. Try again.`);
};

// One call, whichever provider is chosen. Returns the reply text, which must be JSON.
async function askModel(parts: Part[], prompt: string): Promise<string> {
  const provider = getProvider();
  const key = getApiKey(provider);
  if (!key) throw new Error(`Add your ${PROVIDERS[provider].label} key in Settings first.`);
  const model = getModel(provider);
  let url: string;
  let init: RequestInit;
  if (provider === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    init = {
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [...parts.map(p => p.kind === 'text' ? { text: p.text } : { inline_data: { mime_type: p.kind === 'pdf' ? 'application/pdf' : 'image/jpeg', data: p.data } }), { text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0, maxOutputTokens: 60000 },
      }),
    };
  } else if (provider === 'openai') {
    url = 'https://api.openai.com/v1/chat/completions';
    init = {
      headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model, temperature: 0, response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: [...parts.map(p => p.kind === 'text' ? { type: 'text', text: p.text }
          : p.kind === 'image' ? { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${p.data}` } }
          : { type: 'file', file: { filename: 'keys.pdf', file_data: `data:application/pdf;base64,${p.data}` } }), { type: 'text', text: prompt }] }],
      }),
    };
  } else {
    url = 'https://api.anthropic.com/v1/messages';
    init = {
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model, max_tokens: 16000,
        messages: [{ role: 'user', content: [...parts.map(p => p.kind === 'text' ? { type: 'text', text: p.text }
          : { type: p.kind === 'pdf' ? 'document' : 'image', source: { type: 'base64', media_type: p.kind === 'pdf' ? 'application/pdf' : 'image/jpeg', data: p.data } }), { type: 'text', text: prompt }] }],
      }),
    };
  }
  const res = await fetch(url, { method: 'POST', ...init }).catch(() => { throw new Error('No connection. The AI needs internet.'); });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw fail(res, body);
  const text = provider === 'gemini' ? body.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('')
    : provider === 'openai' ? body.choices?.[0]?.message?.content
    : body.content?.find((c: any) => c.type === 'text')?.text;
  const stopped = provider === 'gemini' ? body.candidates?.[0]?.finishReason === 'MAX_TOKENS' : provider === 'openai' ? body.choices?.[0]?.finish_reason === 'length' : body.stop_reason === 'max_tokens';
  if (stopped) throw new Error('Too much in one file. Split it into smaller files.');
  if (!text) throw new Error('The AI sent nothing back. It may have blocked the file. Try another.');
  return text;
}

async function claude(parts: Part[], prompt: string) {
  const text = await askModel(parts, prompt);
  try { return parseJson(text); } catch { throw new Error('The AI could not read that. Try a clearer file or photo.'); }
}

const KEY_PROMPT = 'This holds MCQ answer keys for Bangladesh NCTB Class 9-10 exams. It may contain several keys, for different boards, schools, subjects or years. Return ONLY JSON {"exams":[{"board":"","school":"","subject":"","year":"","title":"","key":{"1":"B"}}]} with one entry per separate key. Options ক/খ/গ/ঘ or 1/2/3/4 mean A/B/C/D. Leave a field as "" if it does not say. Omit any question without a clear answer. Do not solve questions or guess.';

export async function readKeys(file: Part, board: string, school: string, subject: string) {
  return toSets(await claude([file], KEY_PROMPT), board, school, subject);
}

/** Answers pasted or typed as plain text, in any layout: "1-B 2-C", "১. ক", a table copied from a guide, and so on. */
export async function readKeysText(text: string, board: string, school: string, subject: string) {
  return toSets(await claude([{ kind: 'text', text: `Pasted content:\n${text.slice(0, 60000)}` }], KEY_PROMPT), board, school, subject);
}

export async function readSheet(images: string[], total: number) {
  const json = await claude(images.map(image),
    `These photos show a student's MCQ answer sheet. Answers are marked with a tick or check mark (or a filled circle) on the chosen option. Options A/B/C/D may be written ক/খ/গ/ঘ or 1/2/3/4; report them as A, B, C, D. The sheet has questions 1 to ${total}. Include every number. Use null if nothing is marked. If two options are marked or you cannot tell, use null and list the number in "unclear". Do not guess and do not solve the questions. Return ONLY JSON: {"answers":{"1":"B","2":null},"unclear":[3]}`);
  return toPicks(json, total);
}

/**
 * CamScanner-style scanning: the phone's document scanner finds the page edges, crops and straightens each page,
 * lets you retake or add pages, and can import from the gallery. Returns the pages as base64 JPEGs, sized to keep
 * small print readable.
 */
export async function scanPages(maxPages = 24): Promise<string[]> {
  if (Platform.OS === 'android') {
    const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
    if (ok !== PermissionsAndroid.RESULTS.GRANTED) throw new Error('Camera permission is off. Allow it in the phone settings.');
  }
  const { scannedImages, status } = await DocumentScanner.scanDocument({ maxNumDocuments: maxPages, croppedImageQuality: 90, responseType: 'imageFilePath' as any });
  if (status !== 'success' || !scannedImages?.length) return [];
  const out: string[] = [];
  for (const p of scannedImages) out.push(await shrink(/^(file|content):/.test(p) ? p : `file://${p}`, undefined, undefined, 2200));
  return out;
}

const PAGES_NOTE = ' These are consecutive pages of one document. A key may continue from one page to the next, and one page may hold several keys, for different boards, schools, subjects or years. Read every key on every page.';
/** Reads many scanned pages, a few at a time, and joins keys that run across pages. */
export async function readKeysPages(pages: string[], board: string, school: string, subject: string, onProgress?: (done: number, total: number) => void) {
  const all: ReturnType<typeof toSets> = [];
  const size = 5;
  for (let i = 0; i < pages.length; i += size) {
    onProgress?.(i, pages.length);
    all.push(...toSets(await claude(pages.slice(i, i + size).map(image), KEY_PROMPT + PAGES_NOTE), board, school, subject));
  }
  onProgress?.(pages.length, pages.length);
  return mergeSets(all);
}
