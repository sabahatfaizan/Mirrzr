import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/worker.js';

class FakeKV {
  data = new Map<string, string>();
  async get(key: string, type?: string) {
    const value = this.data.get(key);
    if (value === undefined) return null;
    return type === 'json' ? JSON.parse(value) : value;
  }
  async put(key: string, value: string) { this.data.set(key, value); }
}
const env = () => ({ LIB: new FakeKV(), ADMIN_TOKEN: 'private-test-passcode', GEMINI_KEY: 'test-gemini-key' });
const request = (path: string, method = 'GET', body?: unknown, token?: string, extra: Record<string, string> = {}) =>
  new Request('https://grader.example' + path, {
    method,
    headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { 'x-admin-token': token } : {}), ...extra },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

test('public library starts empty and admin check requires the passcode', async () => {
  const e = env();
  const library = await worker.fetch(request('/library'), e);
  assert.equal(library.status, 200);
  assert.deepEqual(await library.json(), { version: 1, updated: '', papers: [] });
  assert.equal((await worker.fetch(request('/admin/check'), e)).status, 401);
  assert.deepEqual(await (await worker.fetch(request('/admin/check', 'GET', undefined, e.ADMIN_TOKEN), e)).json(), { ok: true });
});

test('admin can upsert papers and codes are normalised', async () => {
  const e = env();
  const body = { papers: [{ code: 'ssc dhk-24 ban1', level: 'SSC', subject: 'Bangla', year: '2024', key: 'ABCD' }] };
  const saved = await worker.fetch(request('/library/papers', 'POST', body, e.ADMIN_TOKEN), e);
  assert.equal(saved.status, 200);
  const data = await saved.json();
  assert.equal(data.addedOrUpdated, 1);
  const papers = await (await worker.fetch(request('/library'), e)).json();
  assert.equal(papers.papers.length, 1);
  assert.equal(papers.papers[0].code, 'ssc dhk-24 ban1');
  const overwrite = await worker.fetch(request('/library/papers', 'POST', { papers: [{ ...body.papers[0], code: 'SSCDHK24BAN1', key: 'DDDD' }] }, e.ADMIN_TOKEN), e);
  assert.equal(overwrite.status, 200);
  const after = await (await worker.fetch(request('/library'), e)).json();
  assert.equal(after.papers.length, 1);
  assert.equal(after.papers[0].key['1'], 'D');
});

test('paper validation rejects bad keys, duplicate codes and unauthorised edits', async () => {
  const e = env();
  assert.equal((await worker.fetch(request('/library/papers', 'POST', { papers: [{ code: 'X', level: 'SSC', subject: 'Math', key: 'ABX' }] }, e.ADMIN_TOKEN), e)).status, 400);
  assert.equal((await worker.fetch(request('/library/papers', 'POST', { papers: [
    { code: 'X-1', level: 'SSC', subject: 'Math', key: 'AB' },
    { code: 'x1', level: 'SSC', subject: 'Math', key: 'CD' }
  ] }, e.ADMIN_TOKEN), e)).status, 400);
  assert.equal((await worker.fetch(request('/library/papers', 'POST', { papers: [] }), e)).status, 401);
});

test('admin can delete a paper by normalised code', async () => {
  const e = env();
  await worker.fetch(request('/library/papers', 'POST', { papers: [{ code: 'HSC-ICT', level: 'HSC', subject: 'ICT', key: 'AB' }] }, e.ADMIN_TOKEN), e);
  assert.equal((await worker.fetch(request('/library/papers/hsc%20ict', 'DELETE', undefined, e.ADMIN_TOKEN), e)).status, 200);
  const remaining = await (await worker.fetch(request('/library'), e)).json();
  assert.equal(remaining.papers.length, 0);
});

test('AI endpoint forwards Gemini JSON and applies the device limit', async () => {
  const e = env();
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }), { status: 200 })) as typeof fetch;
  try {
    const response = await worker.fetch(request('/ai', 'POST', { parts: [{ kind: 'text', text: 'hello' }], prompt: 'JSON please' }, undefined, { 'x-device': 'device-1' }), e);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { text: '{"ok":true}' });
    const day = new Date().toISOString().slice(0, 10);
    await e.LIB.put('rate:' + day + ':device-full', '60');
    const limited = await worker.fetch(request('/ai', 'POST', { parts: [], prompt: 'hello' }, undefined, { 'x-device': 'device-full' }), e);
    assert.equal(limited.status, 429);
  } finally { globalThis.fetch = original; }
});
