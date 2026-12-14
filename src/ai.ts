import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as SecureStore from 'expo-secure-store';
import { parseJson, toPicks, toSets } from './extract.ts';

// The key is typed in by the phone's owner and kept in encrypted storage. It is never in the code or the APK.
export const getApiKey = () => SecureStore.getItem('anthropic_key') ?? '';
export const setApiKey = (v: string) => SecureStore.setItem('anthropic_key', v.trim());

type Block = Record<string, unknown>;
const image = (data: string): Block => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } });

async function shrink(uri: string, width?: number, height?: number) {
  const ctx = ImageManipulator.manipulate(uri);
  let img = await ctx.renderAsync();
  width ??= img.width;
  height ??= img.height;
  if (Math.max(width, height) > 1800) {
    ctx.resize(width > height ? { width: 1800 } : { height: 1800 });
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

export async function pickKeyFile(): Promise<{ name: string; block: Block } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*', 'text/*'] });
  if (res.canceled) return null;
  const { uri, name, mimeType = '', size = 0 } = res.assets[0];
  if (size > 10_000_000) throw new Error('That file is over 10 MB. Split it into smaller files.');
  if (mimeType.startsWith('image/')) return { name, block: image(await shrink(uri)) };
  if (mimeType === 'application/pdf' || /\.pdf$/i.test(name))
    return { name, block: { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: await new File(uri).base64() } } };
  return { name, block: { type: 'text', text: await new File(uri).text() } };
}

async function claude(content: Block[]) {
  const key = getApiKey();
  if (!key) throw new Error('Add your Anthropic API key in Settings first.');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 16000, messages: [{ role: 'user', content }] }),
  }).catch(() => { throw new Error('No connection. The AI needs internet.'); });
  const msg = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(msg.error?.message ?? `AI error ${res.status}`);
  if (msg.stop_reason === 'max_tokens') throw new Error('Too much in one file. Split it into smaller files.');
  try {
    return parseJson(msg.content.find((c: Block) => c.type === 'text').text);
  } catch {
    throw new Error('The AI could not read that. Try a clearer file or photo.');
  }
}

export async function readKeys(file: Block, board: string, school: string) {
  const json = await claude([file, { type: 'text', text:
    'This file holds MCQ answer keys for Bangladesh NCTB Class 9-10 exams. It may contain several keys, for different boards, schools, subjects or years. Return ONLY JSON {"exams":[{"board":"","school":"","subject":"","year":"","title":"","key":{"1":"B"}}]} with one entry per separate key. Options ক/খ/গ/ঘ or 1/2/3/4 mean A/B/C/D. Leave a field as "" if the file does not say. Omit any question without a clear answer. Do not solve questions or guess.' }]);
  return toSets(json, board, school);
}

export async function readSheet(images: string[], total: number) {
  const json = await claude([...images.map(image), { type: 'text', text:
    `These photos show a student's MCQ answer sheet. Answers are marked with a tick or check mark (or a filled circle) on the chosen option. Options A/B/C/D may be written ক/খ/গ/ঘ or 1/2/3/4; report them as A, B, C, D. The sheet has questions 1 to ${total}. Include every number. Use null if nothing is marked. If two options are marked or you cannot tell, use null and list the number in "unclear". Do not guess and do not solve the questions. Return ONLY JSON: {"answers":{"1":"B","2":null},"unclear":[3]}` }]);
  return toPicks(json, total);
}
