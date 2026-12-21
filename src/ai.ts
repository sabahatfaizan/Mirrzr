import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { cacheDirectory, deleteAsync, writeAsStringAsync } from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as SecureStore from 'expo-secure-store';
import DocumentScanner, { ResponseType, ScanDocumentResponseStatus } from '@preeternal/react-native-document-scanner-plugin';
import { Alert } from 'react-native';
import { mergeReadings, mergeSets, parseJson, toPicks, toSets } from './extract.ts';
import { toHeading, type Heading } from './library.ts';
import { SERVER } from './config';

// Keys are typed in by the phone's owner and kept in encrypted storage. They are never in the code or the APK.
export type Provider = 'gemini' | 'groq' | 'openai' | 'anthropic';
export const PROVIDERS: Record<Provider, { label: string; model: string; hint: string; free: boolean; keyUrl: string }> = {
  gemini: { label: 'Google Gemini (free)', model: 'gemini-2.5-flash', hint: 'Free key at aistudio.google.com/apikey. No card needed.', free: true, keyUrl: 'https://aistudio.google.com/apikey' },
  groq: { label: 'Groq (free)', model: 'qwen/qwen3.8-27b', hint: 'Free key at console.groq.com/keys. No card needed. Reads up to 5 pages at a time, photos only (no PDF).', free: true, keyUrl: 'https://console.groq.com/keys' },
  openai: { label: 'OpenAI (ChatGPT)', model: 'gpt-4o-mini', hint: 'Key from platform.openai.com. Paid per scan, separate from a ChatGPT subscription.', free: false, keyUrl: 'https://platform.openai.com/api-keys' },
  anthropic: { label: 'Anthropic (Claude)', model: 'claude-sonnet-5-5', hint: 'Key from console.anthropic.com. Paid per scan.', free: false, keyUrl: 'https://console.anthropic.com/settings/keys' },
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

function getDeviceId() {
  const existing = store('device_id');
  if (existing) return existing;
  const id = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  SecureStore.setItem('device_id', id);
  return id;
}

async function shrink(uri: string, width?: number, height?: number, maxSide = 2400) {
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

/**
 * Cuts a photo into three overlapping strips so small print and pencil marks are sent enlarged. A raw phone photo of a
 * whole book page (answer grids, columns of questions) is often too small for the AI to read in one piece, which is why
 * people used to have to scan it first. 'rows' = top/middle/bottom, 'cols' = left/middle/right.
 */
async function strips(b64: string, mode: 'rows' | 'cols'): Promise<string[]> {
  const uri = `${cacheDirectory}strip-src-${Date.now()}.jpg`;
  try {
    await writeAsStringAsync(uri, b64, { encoding: 'base64' });
    const { width: w, height: h } = await ImageManipulator.manipulate(uri).renderAsync();
    const n = 3, overlap = 0.35;
    const whole = mode === 'rows' ? h : w;
    const size = whole / (1 + (n - 1) * (1 - overlap));
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      const start = Math.round(i * size * (1 - overlap));
      const len = Math.round(Math.min(size, whole - start));
      const ctx = ImageManipulator.manipulate(uri);
      ctx.crop(mode === 'rows' ? { originX: 0, originY: start, width: w, height: len } : { originX: start, originY: 0, width: len, height: h });
      const img = await ctx.renderAsync();
      out.push((await img.saveAsync({ compress: 0.85, format: SaveFormat.JPEG, base64: true })).base64!);
    }
    return out;
  } catch { return []; } // if cutting fails, the whole page alone is still sent
  finally { deleteAsync(uri, { idempotent: true }).catch(() => {}); }
}
const STRIPS_NOTE = (mode: 'rows' | 'cols') => ` The FIRST image is the whole page. The next three images are ENLARGED, OVERLAPPING ${mode === 'rows' ? 'horizontal strips (top, middle, bottom)' : 'vertical strips (left, middle, right)'} of that same page, for reading small print and marks clearly. Use the whole page to find headings and layout, and the strips to read details. Because the strips overlap, the same item can appear twice: report each exam and each question once.`;

export async function getPhoto(camera: boolean) {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Camera permission is off.');
  const res = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (res.canceled) return null;
  return shrink(res.assets[0].uri, res.assets[0].width, res.assets[0].height);
}

/** Pick multiple ordinary gallery photos for one answer sheet. */
export async function getPhotos(limit = 4): Promise<string[]> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: limit, quality: 1 });
  if (res.canceled) return [];
  const assets = res.assets.slice(0, limit);
  const pages: string[] = [];
  for (const asset of assets) pages.push(await shrink(asset.uri, asset.width, asset.height));
  return pages;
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

const fail = (res: Response, body: any, who = 'Google') => {
  const raw = body?.error?.message ?? body?.error ?? '';
  const detail = typeof raw === 'string' ? raw.slice(0, 160) : '';
  if (res.status === 429) return new Error(/limit:\s*0/i.test(String(raw)) || /not available|no free/i.test(String(raw))
    ? `${who} gives this key no free use of this model. Make a new key and paste it again. ${detail}`.trim()
    : `${who} says the free limit was reached. Wait a minute and try again. ${detail}`.trim());
  if (res.status === 503 || res.status === 500) return new Error(`${who}'s AI is busy right now. Wait a minute and try again.`);
  if (res.status === 401 || res.status === 403 || (res.status === 400 && /key/i.test(detail))) return new Error(`The AI did not accept your key. Check it in Settings. ${detail}`.trim());
  return new Error(`AI error ${res.status}. ${detail}`.trim());
};

// Google retires model names from time to time. When the saved one is gone, find a current Flash model and use it.
async function pickGeminiModel(key: string): Promise<string | null> {
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
    const body = await res.json();
    const names: string[] = (body.models ?? []).filter((m: any) => m.supportedGenerationMethods?.includes('generateContent')).map((m: any) => String(m.name).replace('models/', '')).filter((n: string) => /flash/.test(n) && !/(image|tts|live|audio|embed)/.test(n));
    const stable = names.filter(n => !/(lite|exp|preview|latest|thinking)/.test(n));
    return (stable.length ? stable : names).sort((x, y) => y.localeCompare(x, undefined, { numeric: true }))[0] ?? null;
  } catch { return null; }
}

// Models that read photos and are free. Free catalogues change, so when one is busy, gone or over its limit the next is tried.
const BACKUPS: Partial<Record<Provider, string[]>> = {
  gemini: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.0-flash'],
  groq: ['qwen/qwen3.8-27b', 'qwen/qwen3.6-27b', 'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct'],
};

// One call, whichever provider is chosen. Returns the reply text, which must be JSON.
async function askModel(parts: Part[], prompt: string): Promise<string> {
  const server = SERVER.trim().replace(/\/+$/, '');
  if (server) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-device': getDeviceId() };
    const adminToken = store('admin_token');
    if (adminToken) headers['x-admin-token'] = adminToken;
    let response: Response;
    try {
      response = await fetch(`${server}/ai`, { method: 'POST', headers, body: JSON.stringify({ parts, prompt }) });
    } catch { throw new Error('No connection to the AI server. Check your internet and try again.'); }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : `AI server error (${response.status}).`);
    if (typeof result.text !== 'string' || !result.text) throw new Error('The AI server returned an empty response. Try again.');
    return result.text;
  }
  const provider = getProvider();
  const key = getApiKey(provider);
  if (!key) throw new Error('The AI server is not configured yet. The app owner must deploy it or add an AI key in Creator tools.');
  if (provider === 'groq') {
    if (parts.some(p => p.kind === 'pdf')) throw new Error('Groq cannot read PDFs. Use a photo of the page, or switch to Gemini in Settings.');
    if (parts.filter(p => p.kind === 'image').length > 5) throw new Error('Groq reads up to 5 pages at a time. Scan fewer pages, or switch to Gemini in Settings.');
  }
  const build = (model: string): { url: string; init: RequestInit } => {
    if (provider === 'gemini') return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      init: {
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [...parts.map(p => p.kind === 'text' ? { text: p.text } : { inline_data: { mime_type: p.kind === 'pdf' ? 'application/pdf' : 'image/jpeg', data: p.data } }), { text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0, maxOutputTokens: 60000 },
        }),
      },
    };
    if (provider === 'openai' || provider === 'groq') return {
      url: provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions',
      init: {
        headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model, temperature: 0, response_format: { type: 'json_object' }, ...(provider === 'groq' ? { max_completion_tokens: 8192 } : {}),
          messages: [{ role: 'user', content: [...parts.map(p => p.kind === 'text' ? { type: 'text', text: p.text }
            : p.kind === 'image' ? { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${p.data}` } }
            : { type: 'file', file: { filename: 'keys.pdf', file_data: `data:application/pdf;base64,${p.data}` } }), { type: 'text', text: prompt }] }],
        }),
      },
    };
    return {
      url: 'https://api.anthropic.com/v1/messages',
      init: {
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({
          model, max_tokens: 16000,
          messages: [{ role: 'user', content: [...parts.map(p => p.kind === 'text' ? { type: 'text', text: p.text }
            : { type: p.kind === 'pdf' ? 'document' : 'image', source: { type: 'base64', media_type: p.kind === 'pdf' ? 'application/pdf' : 'image/jpeg', data: p.data } }), { type: 'text', text: prompt }] }],
        }),
      },
    };
  };
  const post = (model: string) => { const r = build(model); return fetch(r.url, { method: 'POST', ...r.init }).catch(() => { throw new Error('No connection. The AI needs internet.'); }); };
  const saved = getModel(provider);
  let res = await post(saved);
  // Free models come and go and get busy. On "limit reached", "busy", "not found" or "model retired" the other models are
  // tried in turn, the saved one first; the one that works is remembered.
  const backups = BACKUPS[provider];
  const retry = async (r: Response) => {
    if ([404, 429, 500, 503].includes(r.status)) return true;
    if (r.status !== 400 || provider !== 'groq') return false;
    return /model|decommission|support|vision|image/i.test(JSON.stringify(await r.clone().json().catch(() => ({}))));
  };
  if (backups && !res.ok && (await retry(res))) {
    const tried = [saved];
    for (const alt of backups) {
      if (tried.includes(alt)) continue;
      tried.push(alt);
      const next = await post(alt);
      if (next.ok) { setModel(provider, alt); res = next; break; }
      if (!(await retry(next))) { res = next; break; }
    }
    if (provider === 'gemini' && !res.ok && res.status === 404) {
      const found = await pickGeminiModel(key);
      if (found && !tried.includes(found)) { const next = await post(found); if (next.ok) { setModel(provider, found); res = next; } }
    }
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw fail(res, body, provider === 'groq' ? 'Groq' : 'Google');
  const text = provider === 'gemini' ? body.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('')
    : provider === 'openai' || provider === 'groq' ? String(body.choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '')
    : body.content?.find((c: any) => c.type === 'text')?.text;
  const stopped = provider === 'gemini' ? body.candidates?.[0]?.finishReason === 'MAX_TOKENS' : provider === 'openai' || provider === 'groq' ? body.choices?.[0]?.finish_reason === 'length' : body.stop_reason === 'max_tokens';
  if (stopped) throw new Error('Too much in one file. Split it into smaller files.');
  if (!text) throw new Error('The AI sent nothing back. It may have blocked the file. Try another.');
  return text;
}

/** Sends a tiny request so the owner can see at once whether the key and model work. */
export async function testAi() {
  parseJson(await askModel([], 'Reply with only this JSON: {"ok":true}'));
}

async function claude(parts: Part[], prompt: string) {
  const text = await askModel(parts, prompt);
  try { return parseJson(text); } catch { throw new Error('The AI could not read that. Try a clearer file or photo.'); }
}

const KEY_PROMPT = "This is a scanned answer-key page from a Bangladesh SSC/NCTB guide book (often Panjeree). IMPORTANT: these pages may contain several separate board answer keys on ONE page.\n\nRead the SMALL MCQ ANSWER GRID under each board heading. A typical section has a heading such as \"কুমিল্লা বোর্ড ২০২৪\", followed by a boxed grid with question numbers 1–15 on the first row and 16–30 on the second row. Each question number is paired with a circled Bengali option letter (ক, খ, গ, ঘ) or an equivalent option marker. The grid, not the explanatory prose below it, is the answer key.\n\nThe page may contain multiple sections for different boards and years (for example Cumilla, Chattogram, Sylhet, Mymensingh). Treat EACH board/year grid as a separate exam. Never combine answers from different board sections. Associate each grid only with the heading immediately above it. Extract all clearly visible answers from every grid, including both rows. Bengali digits ০–৯ are question numbers and must be converted to ordinary digits 0–9.\n\nIgnore the numbered written-response questions and paragraphs below the grid, including the heading \"ব্যাখ্যা\" and any prose/explanations. Those numbers are NOT MCQ answer numbers. Do not infer answers from the explanations and do not solve any questions.\n\nReturn ONLY valid JSON in this exact shape:\n{\"exams\":[{\"board\":\"Cumilla Board\",\"school\":\"\",\"subject\":\"\",\"year\":\"2024\",\"title\":\"SSC Bangla 1st Paper\",\"key\":{\"1\":\"A\",\"2\":\"B\",\"3\":\"C\",\"4\":\"D\"}}]}\n\nMap ক=A, খ=B, গ=C, ঘ=D. If a grid uses A/B/C/D or 1/2/3/4, map those to A/B/C/D too. Preserve the exact question number associated with each answer. Do not shift answers between adjacent cells or rows. Include every clearly readable answer. Omit a question only when its answer mark is genuinely unreadable or absent. Never guess. If a grid is partly cut off, return its readable answers rather than discarding the whole section. Use empty strings for metadata not shown. Do not invent school names.";

// One photographed page: the whole page plus enlarged strips of it.
async function keyPage(b64: string) {
  const s = await strips(b64, 'rows');
  return claude([image(b64), ...s.map(image)], KEY_PROMPT + (s.length ? STRIPS_NOTE('rows') : ''));
}
export async function readKeys(file: Part, board: string, school: string, subject: string) {
  return toSets(file.kind === 'image' ? await keyPage(file.data) : await claude([file], KEY_PROMPT), board, school, subject);
}

/** Answers pasted or typed as plain text, in any layout: "1-B 2-C", "১. ক", a table copied from a guide, and so on. */
export async function readKeysText(text: string, board: string, school: string, subject: string) {
  return toSets(await claude([{ kind: 'text', text: `Pasted content:\n${text.slice(0, 60000)}` }], KEY_PROMPT), board, school, subject);
}

const sheetPrompt = (total: number, paper: string) => `You are reading a student's completed Bangladesh SSC/HSC MCQ question paper / answer sheet from photo(s). The uploaded page may look like a photographed printed exam paper rather than a separate OMR form. It may have a board/year heading, several narrow columns of numbered questions, four printed options per question labelled ক/খ/গ/ঘ (or A/B/C/D), handwritten ticks, slashes, circles, underlines or check marks beside the student's selected options, and a printed bubble/answer grid at the bottom.${paper ? ` The paper is: ${paper}.` : ''}

TASK: extract the student's own marked choices by question number. Do NOT read an answer key and do NOT solve the MCQs.

How to read:
- Use the question number PRINTED next to each question. Never count questions by position, and never carry the numbering from one column into the next by counting. Read all question columns from top to bottom, finishing one column before the next, and keep every mark with the question number it sits under.
- For each question, inspect the four printed options and identify the option with a clear handwritten selection mark (typically a pencil/pen tick, check, slash, or circle next to/around the option). Printed option circles, Bengali option labels, decorative marks, and ordinary print are not student selections.
- The page may also contain a printed answer-bubble table at the bottom. Treat it as student answers ONLY if there are clear handwritten filled/marked bubbles in its cells. Do not interpret the preprinted circles or table grid itself as selections. If the bubble table and option-side marks conflict, report the question as unclear rather than choosing one.
- The handwritten marks may be faint, slanted, or partly overlap the printed text. Use the position of the mark relative to the option, not the apparent correctness of the option.
- Ignore board headings, subject details, instructions, page numbers, and any printed answer/explanation text.
- The exam has exactly ${total} questions, numbered 1 to ${total}. Include every question number from 1 through ${total}. If several photos are given, they are the pages of one paper, in order.
- If exactly one option is clearly selected, return it as A/B/C/D. Map ক=A, খ=B, গ=C, ঘ=D. If no option is selected, return null but do NOT add it to unclear. If multiple options appear selected, or the mark cannot confidently be assigned, return null and include that question number in unclear.
- Never guess, never use subject knowledge to infer the answer, and never silently shift a mark to an adjacent question.

Return ONLY valid JSON in this exact shape:
{"answers":{"1":"B","2":null,"3":"D"},"unclear":[2]}`;

const GROUPS_NOTE = ' The images are in order. Each page image is immediately followed by three ENLARGED, OVERLAPPING vertical strips (left, middle, right) of that same page, for seeing faint pencil marks clearly. Use the full page to see the layout and the printed question numbers, and the strips to see the marks. Because the strips overlap, report each question only once.';

/**
 * Reads the student's ticks twice, in two different ways: once from the pages as photographed, once with enlarged strips
 * of every page beside them. An answer is trusted only when both readings agree. Anything they disagree on is left empty
 * and marked for the student to confirm, so a misread mark is flagged instead of being scored.
 */
export async function readSheet(images: string[], total: number, paper = '', onProgress?: (stage: 'first' | 'second' | 'compare') => void) {
  const prompt = sheetPrompt(total, paper);
  onProgress?.('first');
  const first = toPicks(await claude(images.map(image), prompt), total);
  try {
    onProgress?.('second');
    const parts: Part[] = [];
    for (const img of images) {
      parts.push(image(img));
      parts.push(...(await strips(img, 'cols')).map(image));
    }
    if (parts.length === images.length) throw new Error('The enlarged pieces could not be made.');
    const second = toPicks(await claude(parts, prompt + GROUPS_NOTE), total);
    onProgress?.('compare');
    return { ...mergeReadings(first, second, total), checked: true, note: '' };
  } catch (e) {
    return { ...first, agreed: 0, checked: false, note: `The second check did not work (${(e as Error).message}) so this was read once. Check every answer.` };
  }
}

/** Reads the top of the first page: a paper code if one is printed, plus board, school, subject and year, for finding the paper in the library. */
export async function identifyPaper(page: string, known: { boards: string[]; subjects: string[] }): Promise<Heading> {
  const choose = (xs: string[]) => (xs.length ? ` Choose from this list when one fits: ${JSON.stringify(xs)}.` : '');
  const prompt = `This is the first page of a Bangladesh SSC or HSC MCQ question paper (a board paper, a school test or a model test). Read only what is printed in its heading. Do not solve or read any questions.

Return ONLY valid JSON: {"code":"","level":"","board":"","school":"","subject":"","year":""}
- code: a short paper code printed on the page, for example next to "Code", "Paper code" or "কোড", copied exactly as printed. "" if none is printed.
- level: "SSC" or "HSC" if the page says so, otherwise "".
- board: the exam board in English, such as "Dhaka Board". "" if no board is printed.${choose(known.boards)}
- school: the school or college name if printed, otherwise "".
- subject: the subject in English.${choose(known.subjects)}
- year: the four-digit exam year, otherwise "".
Never guess. Use "" for anything you cannot read clearly.`;
  return toHeading(await claude([image(page)], prompt));
}

const askMore = (n: number) =>
  new Promise<boolean>(resolve =>
    Alert.alert('Page added', `${n} page${n > 1 ? 's' : ''} so far. Add another page?`,
      [{ text: 'Done', onPress: () => resolve(false) }, { text: 'Add page', onPress: () => resolve(true) }], { cancelable: false }));

/**
 * Google's on-device document scanner (the same idea as CamScanner): it finds the page by itself, takes the picture
 * when the page is steady, straightens the perspective, crops to the edges, turns it upright, and lets you add more
 * pages or pick photos from the gallery. 'base' mode only crops and rotates; it does not run filters or "clean-up",
 * so faint pencil ticks are never wiped away.
 */
async function scanWithGoogle(max: number): Promise<string[]> {
  const res = await DocumentScanner.scanDocument({
    responseType: ResponseType.ImageFilePath, maxNumDocuments: max, galleryImportAllowed: true, scannerMode: 'base', croppedImageQuality: 95,
  });
  if (res.status !== ScanDocumentResponseStatus.Success) return [];
  const pages: string[] = [];
  for (const path of res.scannedImages) pages.push(await shrink(path.startsWith('file://') || path.startsWith('content://') ? path : `file://${path}`));
  return pages;
}

/** Scans pages. Uses the automatic scanner; if this phone cannot run it, falls back to the ordinary camera. */
export async function capturePages(maxPages = 24): Promise<{ pages: string[]; fallback: boolean }> {
  try {
    return { pages: await scanWithGoogle(maxPages), fallback: false };
  } catch { /* no Google scanner on this phone: use the camera below */ }
  const pages: string[] = [];
  while (pages.length < maxPages) {
    const one = await getPhoto(true);
    if (!one) break;
    pages.push(one);
    if (pages.length >= maxPages || !(await askMore(pages.length))) break;
  }
  return { pages, fallback: true };
}

const PAGES_NOTE = ' These are consecutive pages of one document. A key may continue from one page to the next, and one page may hold several keys, for different boards, schools, subjects or years. Read every key on every page.';
/** Reads many scanned pages, a few at a time, and joins keys that run across pages. */
export async function readKeysPages(pages: string[], board: string, school: string, subject: string, onProgress?: (done: number, total: number) => void) {
  const all: ReturnType<typeof toSets> = [];
  // One request per page, each with the page and its enlarged strips; keys that run over several pages are joined afterwards.
  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i, pages.length);
    all.push(...toSets(await keyPage(pages[i]), board, school, subject));
  }
  onProgress?.(pages.length, pages.length);
  return mergeSets(all);
}
