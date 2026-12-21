import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { Button, Card, FadeIn, Icon, Input, Press, T, Title, c } from '../ui';
import { capturePages, pickKeyFile, readKeys, readKeysPages } from '../ai';
import { getLevel } from '../libraryStore';
import { normCode, parseLibrary, suggestCode, type Level } from '../library.ts';
import type { FoundSet } from '../extract.ts';
import type { Letter } from '../score.ts';
import { SERVER } from '../config';
import { refreshLibrary } from '../libraryStore';

type Draft = {
  code: string; level: Level; board: string; school: string; subject: string; year: string;
  title: string; total: number; key: Record<number, Letter | null>;
};
const letters: Letter[] = ['A', 'B', 'C', 'D'];

function makeDrafts(sets: FoundSet[]): Draft[] {
  const level = getLevel() || 'SSC';
  return sets.map(set => ({
    code: suggestCode({ level, board: set.board, subject: set.subject, year: set.year }),
    level, board: set.board, school: set.school, subject: set.subject, year: set.year,
    title: set.title, total: set.total,
    key: Object.fromEntries(Array.from({ length: set.total }, (_, i) => [i + 1, set.key[i + 1] ?? null]))
  }));
}
function payload(d: Draft) {
  return { code: d.code.trim(), level: d.level, board: d.board.trim(), school: d.school.trim(), subject: d.subject.trim(),
    year: d.year.trim(), title: d.title.trim(), total: d.total,
    key: Array.from({ length: d.total }, (_, i) => d.key[i + 1] ?? '?').join('') };
}
function errorsFor(d: Draft) {
  return parseLibrary({ papers: [payload(d)] }).errors;
}

/** Owner and helpers use this screen to verify the admin passcode, extract keys and approve shared library papers. */
export default function AddKeys({ done, start }: { done: () => void; start?: 'scan' | 'paste' | 'file' }) {
  const [token, setToken] = useState(() => SecureStore.getItem('admin_token') ?? '');
  const [passcode, setPasscode] = useState(() => SecureStore.getItem('admin_token') ?? '');
  const [verified, setVerified] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [pages, setPages] = useState<string[]>([]);

  const verify = async (value: string) => {
    if (!SERVER.trim()) return Alert.alert('Server not configured', 'Deploy the Cloudflare Worker and set SERVER in src/config.ts before uploading shared papers.');
    if (!value.trim()) return Alert.alert('Passcode required', 'Enter the admin passcode first.');
    setChecking(true);
    try {
      const res = await fetch(`${SERVER.trim().replace(/\/+$/, '')}/admin/check`, { headers: { 'x-admin-token': value.trim() } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'The passcode was not accepted.');
      SecureStore.setItem('admin_token', value.trim());
      setToken(value.trim());
      setPasscode(value.trim());
      setVerified(true);
    } catch (e) { setVerified(false); Alert.alert('Could not verify', (e as Error).message); }
    finally { setChecking(false); }
  };

  useEffect(() => { if (token && SERVER.trim()) void verify(token); }, []);

  const addSets = (sets: FoundSet[]) => {
    const next = makeDrafts(sets);
    if (!next.length) return Alert.alert('No answer grids found', 'Try a clearer PDF or photo with the answer grid fully visible.');
    setDrafts(next);
    setPages([]);
  };
  const run = async (job: () => Promise<FoundSet[] | null>) => {
    setBusy(true);
    try { const sets = await job(); if (sets) addSets(sets); }
    catch (e) { Alert.alert('Could not read the answers', (e as Error).message); }
    finally { setBusy(false); setProgress(''); }
  };
  const scan = async () => {
    try {
      const result = await capturePages(24);
      if (result.pages.length) setPages(result.pages);
      else Alert.alert('No pages selected', 'Scan or import at least one page.');
    } catch (e) { Alert.alert('Camera problem', (e as Error).message); }
  };
  const pick = () => run(async () => {
    const file = await pickKeyFile();
    return file ? readKeys(file.block, '', '', '') : null;
  });
  const readScanned = () => run(async () => {
    const sets = await readKeysPages(pages, '', '', '', (done, total) => setProgress(done >= total ? 'Finishing…' : `Reading page ${done + 1} of ${total}…`));
    return sets;
  });
  const update = (index: number, patch: Partial<Draft>) => setDrafts(all => all.map((d, i) => i === index ? { ...d, ...patch } : d));
  const cycle = (index: number, q: number) => setDrafts(all => all.map((d, i) => {
    if (i !== index) return d;
    const current = d.key[q];
    const next = current ? letters[(letters.indexOf(current) + 1) % letters.length] : 'A';
    return { ...d, key: { ...d.key, [q]: next } };
  }));

  const validation = drafts.map((draft, i) => {
    const errs = errorsFor(draft);
    const code = normCode(draft.code);
    const duplicate = !!code && drafts.some((other, j) => j !== i && normCode(other.code) === code);
    return { errs, duplicate };
  });
  const canApprove = verified && drafts.length > 0 && validation.every(v => !v.errs.length && !v.duplicate);

  const approve = async () => {
    if (!canApprove) return;
    setBusy(true);
    try {
      const res = await fetch(`${SERVER.trim().replace(/\/+$/, '')}/library/papers`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-admin-token': token },
        body: JSON.stringify({ papers: drafts.map(payload) })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Server error (${res.status}).`);
      await refreshLibrary().catch(() => {});
      Alert.alert('Shared papers saved', `${data.addedOrUpdated ?? drafts.length} paper(s) are now in the shared library.`, [{ text: 'OK', onPress: done }]);
    } catch (e) { Alert.alert('Could not save papers', (e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Title>Upload answer keys</Title>
      {!verified ? (
        <FadeIn><Card>
          <Icon name="lock-outline" size={28} color={c.lime} />
          <T bold size={17}>Admin verification</T>
          <T color={c.dim} size={12}>Enter the shared admin passcode once. It is stored securely on this phone and used to approve or delete papers.</T>
          <Input placeholder="Admin passcode" value={passcode} onChangeText={setPasscode} secureTextEntry autoCapitalize="none" autoCorrect={false} />
          <Button title="Verify passcode" busy={checking} disabled={checking || !SERVER.trim()} onPress={() => verify(passcode)} />
          {!SERVER.trim() && <T color={c.red} size={12}>The Worker URL has not been added to src/config.ts yet.</T>}
        </Card></FadeIn>
      ) : (
        <FadeIn><Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icon name="shield-check-outline" color={c.lime} size={23} />
          <View style={{ flex: 1 }}><T bold>Admin verified</T><T size={11} color={c.dim}>Passcode stored securely on this phone.</T></View>
          <Press onPress={() => { void SecureStore.deleteItemAsync('admin_token'); setToken(''); setPasscode(''); setVerified(false); }} label="Forget passcode"><T size={12} color={c.red}>Forget</T></Press>
        </Card></FadeIn>
      )}
      {verified && (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button ghost icon="camera-outline" title="Scan pages" disabled={busy} onPress={scan} /></View>
            <View style={{ flex: 1 }}><Button ghost icon="file-pdf-box" title="Choose PDF / photo" disabled={busy} onPress={pick} /></View>
          </View>
          {pages.length > 0 && <Card>
            <T bold>{pages.length} page(s) ready</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {pages.map((page, i) => <View key={i} style={{ width: 44, height: 56, borderRadius: 7, backgroundColor: c.head, alignItems: 'center', justifyContent: 'center' }}><Icon name="file-document-outline" color={c.aqua} /><T size={10}>{i + 1}</T></View>)}
            </View>
            <Button icon="text-box-search-outline" title={busy ? (progress || 'Reading…') : 'Read answer grids'} busy={busy} onPress={readScanned} />
          </Card>}
          {drafts.map((d, i) => {
            const errs = validation[i].errs;
            const missing = Array.from({ length: d.total }, (_, n) => n + 1).filter(q => !d.key[q]);
            return <FadeIn key={i} y={8}><Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <T bold size={17}>Paper {i + 1}</T>
                <Press onPress={() => setDrafts(all => all.filter((_, j) => j !== i))} label="Remove draft"><Icon name="trash-can-outline" color={c.dim} /></Press>
              </View>
              <T size={11} color={c.dim}>Review every field and every answer before approving.</T>
              <T size={11} color={c.dim}>Paper code</T>
              <Input value={d.code} onChangeText={v => update(i, { code: v })} autoCapitalize="characters" />
              <T size={11} color={c.dim}>Level</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['SSC', 'HSC'] as const).map(level => <Press key={level} onPress={() => update(i, { level })} style={{ flex: 1, padding: 10, borderRadius: 12, alignItems: 'center', backgroundColor: d.level === level ? c.lime : c.head, borderWidth: 1, borderColor: d.level === level ? c.lime : c.line }}><T bold color={d.level === level ? '#0B1020' : c.text}>{level}</T></Press>)}
              </View>
              <Input placeholder="Board" value={d.board} onChangeText={v => update(i, { board: v })} />
              <Input placeholder="School" value={d.school} onChangeText={v => update(i, { school: v })} />
              <Input placeholder="Subject" value={d.subject} onChangeText={v => update(i, { subject: v })} />
              <Input placeholder="Year" value={d.year} onChangeText={v => update(i, { year: v })} />
              <Input placeholder="Paper title" value={d.title} onChangeText={v => update(i, { title: v })} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T bold>Answer key · {d.total} questions</T>
                <T size={11} color={missing.length ? c.red : c.lime}>{missing.length ? `${missing.length} missing` : 'Complete'}</T>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                {Array.from({ length: d.total }, (_, n) => n + 1).map(q => {
                  const answer = d.key[q];
                  return <Press key={q} onPress={() => cycle(i, q)} label={`Question ${q}: ${answer || 'missing'}. Tap to cycle answer.`} style={{ width: '9%', minWidth: 28, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: answer ? c.limeSoft : '#3A2630', borderWidth: 1, borderColor: answer ? c.limeDeep : c.red }}>
                    <T size={9} color={c.dim}>{q}</T><T bold size={13} color={answer ? c.lime : c.red}>{answer || '—'}</T>
                  </Press>;
                })}
              </View>
              {errs.map((error, n) => <T key={n} size={11} color={c.red}>{error.replace(/^Paper [^:]+: /, '')}</T>)}
              {validation[i].duplicate && <T size={11} color={c.red}>This code duplicates another draft in this upload.</T>}
              <T size={11} color={c.dim}>Tap a cell to cycle A → B → C → D. Missing answers must be filled before approval.</T>
            </Card></FadeIn>;
          })}
          {drafts.length > 0 && <Button icon="cloud-upload-outline" title={busy ? 'Saving…' : `Approve and share ${drafts.length} paper(s)`} busy={busy} disabled={!canApprove || busy} onPress={approve} />}
        </>
      )}
    </>
  );
}
