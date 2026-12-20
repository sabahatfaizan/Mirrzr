import { useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import { BigAction, Button, Card, Icon, Input, Select, T, Title, c } from '../ui';
import { saveSets } from '../db';
import { capturePages, pickKeyFile, readKeys, readKeysPages, readKeysText } from '../ai';
import { BOARDS, SUBJECTS } from '../data';
import type { FoundSet } from '../extract.ts';

// Adding answers: three ways in (scan, paste, file), one result screen to confirm. Board, subject and school are
// optional details that fill in only what the pages do not say themselves.
export default function AddKeys({ done }: { done: () => void }) {
  const [mode, setMode] = useState<'paste' | null>(null);
  const [pasted, setPasted] = useState('');
  const [pages, setPages] = useState<string[]>([]);
  const [details, setDetails] = useState(false);
  const [board, setBoard] = useState('');
  const [subject, setSubject] = useState('');
  const [school, setSchool] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const review = (sets: FoundSet[]) => {
    const good = sets.filter(s => !s.missing.length);
    const bad = sets.filter(s => s.missing.length);
    const skipped = bad.map(s => `${s.title}: could not read Q${s.missing.join(', ')}`).join('\n');
    if (!good.length) return Alert.alert('No complete answer key found', skipped || 'Check that the pages show question numbers and answers.');
    const names = good.map(s => `• ${[s.board, s.school, s.title, s.year].filter(Boolean).join(' · ')} (${s.total} Q)`);
    const listed = names.length > 12 ? [...names.slice(0, 12), `…and ${names.length - 12} more`] : names;
    Alert.alert(`Found ${good.length} ${good.length === 1 ? 'key' : 'keys'}`, listed.join('\n') + (skipped ? `\n\nNot saved:\n${skipped}` : ''),
      [{ text: 'Cancel' }, { text: 'Save', onPress: () => {
        const r = saveSets(good);
        Alert.alert('Saved', `${r.added} new, ${r.updated} updated.`, [{ text: 'OK', onPress: done }]);
      } }]);
  };
  const run = async (job: () => Promise<FoundSet[] | null>) => {
    try {
      setBusy(true);
      const sets = await job();
      if (sets) review(sets);
    } catch (e) { Alert.alert('Could not read it', (e as Error).message); }
    finally { setBusy(false); setProgress(''); }
  };

  const scan = async () => {
    try {
      const r = await capturePages(24 - pages.length);
      setPages(p => [...p, ...r.pages].slice(0, 24));
      if (r.fallback && r.pages.length) Alert.alert('Basic camera used', 'The page scanner could not start on this phone, so the normal camera took this photo. Take one photo per page.');
    } catch (e) { Alert.alert('Camera problem', (e as Error).message); }
  };
  const file = () => run(async () => {
    const f = await pickKeyFile();
    return f ? readKeys(f.block, board, school, subject) : null;
  });

  return (
    <>
      <Title>Add answers</Title>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <BigAction icon="camera-outline" label="Scan" onPress={scan} disabled={busy} />
        <BigAction icon="clipboard-text-outline" label="Paste" active={mode === 'paste'} onPress={() => setMode(mode === 'paste' ? null : 'paste')} disabled={busy} />
        <BigAction icon="file-upload-outline" label="File" onPress={file} disabled={busy} />
      </View>

      {pages.length > 0 && (
        <Card>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {pages.map((b, i) => (
              <Pressable key={i} accessibilityLabel={`Remove page ${i + 1}`} onPress={() => setPages(p => p.filter((_, j) => j !== i))}>
                <Image source={{ uri: `data:image/jpeg;base64,${b}` }} style={{ width: 70, height: 94, borderRadius: 6 }} />
                <View style={{ position: 'absolute', top: 2, right: 2, backgroundColor: '#000a', borderRadius: 9 }}><Icon name="close" size={16} /></View>
              </Pressable>
            ))}
          </View>
          <Button icon="creation" title={busy ? (progress || 'Reading…') : `Read ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`} busy={busy} disabled={busy}
            onPress={() => run(async () => { const r = await readKeysPages(pages, board, school, subject, (d, t) => setProgress(d >= t ? '' : `Pages ${d + 1}–${Math.min(d + 5, t)} of ${t}…`)); setPages([]); return r; })} />
        </Card>
      )}

      {mode === 'paste' && (
        <Card>
          <Input multiline placeholder="Paste answers: 1-B 2-C 3-A…" value={pasted} onChangeText={setPasted} style={{ minHeight: 120, textAlignVertical: 'top' }} />
          <Button icon="creation" title={busy ? 'Reading…' : 'Read'} busy={busy} disabled={!pasted.trim() || busy} onPress={() => run(async () => { const r = await readKeysText(pasted, board, school, subject); setPasted(''); return r; })} />
        </Card>
      )}

      <Pressable onPress={() => setDetails(d => !d)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 }}>
        <Icon name={details ? 'chevron-up' : 'chevron-down'} size={20} color={c.dim} />
        <T color={c.dim}>Board, subject, school (optional)</T>
      </Pressable>
      {details && (
        <Card>
          <Select label="Board" value={board} options={BOARDS} onChange={setBoard} allowOther />
          <Select label="Subject" value={subject} options={SUBJECTS} onChange={setSubject} allowOther />
          <Input placeholder="School" value={school} onChangeText={setSchool} />
          <T size={12} color={c.dim}>Used only when the pages don't say.</T>
        </Card>
      )}
    </>
  );
}
