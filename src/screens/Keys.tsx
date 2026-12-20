import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Button, Card, Icon, Input, Select, T, Title, c } from '../ui';
import { deleteExam, exportLibrary, listExams, saveSets } from '../db';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Image } from 'react-native';
import { pickKeyFile, readKeys, readKeysPages, readKeysText, scanPages } from '../ai';
import { BOARDS, SUBJECTS } from '../data';
import { toSets, type FoundSet } from '../extract.ts';

const line = (e: { board: string; school: string; subject: string; year: string; total: number }) =>
  [e.school, e.subject, e.year, `${e.total} questions`].filter(Boolean).join(' · ');

export default function Keys() {
  const [board, setBoard] = useState('');
  const [subject, setSubject] = useState('');
  const [school, setSchool] = useState('');
  const [pasted, setPasted] = useState('');
  const [busy, setBusy] = useState<'file' | 'text' | 'pages' | null>(null);
  const [pages, setPages] = useState<string[]>([]);
  const [progress, setProgress] = useState('');
  const [fBoard, setFBoard] = useState('');
  const [fSubject, setFSubject] = useState('');
  const [, refresh] = useState(0);
  const exams = listExams();

  const review = (sets: FoundSet[], after?: () => void) => {
    const good = sets.filter(s => !s.missing.length);
    const bad = sets.filter(s => s.missing.length);
    const skipped = bad.map(s => `${s.title}: could not read Q${s.missing.join(', ')}`).join('\n');
    if (!good.length) return Alert.alert('No complete answer key found', skipped || 'Check that it shows question numbers and answers.');
    const names = good.map(s => `• ${[s.board, s.school, s.title, s.year].filter(Boolean).join(' · ')} (${s.total} Q)`);
    const listed = names.length > 12 ? [...names.slice(0, 12), `…and ${names.length - 12} more`] : names;
    Alert.alert(`Found ${good.length} answer ${good.length === 1 ? 'key' : 'keys'}`,
      listed.join('\n') + (skipped ? `\n\nNot saved:\n${skipped}` : ''),
      [{ text: 'Cancel' }, { text: 'Save all', onPress: () => {
        const r = saveSets(good);
        after?.(); refresh(n => n + 1);
        Alert.alert('Saved to your library', `${r.added} new, ${r.updated} updated.`);
      } }]);
  };
  const run = async (kind: 'file' | 'text' | 'pages', job: () => Promise<FoundSet[] | null>, after?: () => void) => {
    try {
      setBusy(kind);
      const sets = await job();
      if (sets) review(sets, after);
    } catch (e) { Alert.alert('Could not read it', (e as Error).message); }
    finally { setBusy(null); }
  };
  const upload = () => run('file', async () => {
    const file = await pickKeyFile();
    return file ? readKeys(file.block, board, school, subject) : null;
  });
  const scan = async () => {
    try {
      const got = await scanPages(24 - pages.length);
      if (got.length) setPages(p => [...p, ...got].slice(0, 24));
    } catch (e) { Alert.alert('Scan failed', (e as Error).message); }
  };
  const readPages = () => run('pages', () => readKeysPages(pages, board, school, subject, (d, t) => setProgress(d >= t ? '' : `Reading pages ${d + 1}–${Math.min(d + 5, t)} of ${t}…`)), () => setPages([]));
  const backup = async () => {
    try {
      const f = new File(Paths.cache, 'mcq-grader-library.json');
      if (!f.exists) f.create();
      f.write(JSON.stringify(exportLibrary(), null, 1));
      await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: 'Save your answer library' });
    } catch (e) { Alert.alert('Backup failed', (e as Error).message); }
  };
  const restore = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/*'] });
      if (res.canceled) return;
      const sets = toSets(JSON.parse(await new File(res.assets[0].uri).text())).filter(s => !s.missing.length);
      if (!sets.length) return Alert.alert('Nothing to restore', 'That file has no complete answer keys.');
      const r = saveSets(sets);
      refresh(n => n + 1);
      Alert.alert('Library restored', `${r.added} new, ${r.updated} updated.`);
    } catch { Alert.alert('Restore failed', 'That is not a library file made by this app.'); }
  };
  const addText = () => run('text', () => readKeysText(pasted, board, school, subject), () => setPasted(''));

  const boards = [...new Set(exams.map(e => e.board).filter(Boolean))].sort();
  const subjects = [...new Set(exams.filter(e => !fBoard || e.board === fBoard).map(e => e.subject).filter(Boolean))].sort();
  const shown = exams.filter(e => (!fBoard || e.board === fBoard) && (!fSubject || e.subject === fSubject));
  const groups = [...new Set(shown.map(e => e.board || 'No board'))].sort();

  return (
    <>
      <Title>Answer Keys</Title>
      <Card>
        <T bold>Which exam are these for?</T>
        <T color={c.dim} size={12}>Used when the file or text doesn't name them.</T>
        <Select label="Board" value={board} options={BOARDS} onChange={setBoard} allowOther />
        <Select label="Subject" value={subject} options={SUBJECTS} onChange={setSubject} allowOther />
        <Input placeholder="School (optional)" value={school} onChangeText={setSchool} />
      </Card>
      <Card>
        <T bold>Scan pages</T>
        <T color={c.dim} size={12}>Like CamScanner: it finds the page edges, straightens each page, and takes many pages in one go. One page can hold keys for many boards and subjects.</T>
        {pages.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {pages.map((b, i) => (
              <Pressable key={i} accessibilityLabel={`Remove page ${i + 1}`} onPress={() => setPages(p => p.filter((_, j) => j !== i))}>
                <Image source={{ uri: `data:image/jpeg;base64,${b}` }} style={{ width: 70, height: 94, borderRadius: 6 }} />
                <View style={{ position: 'absolute', top: 2, right: 2, backgroundColor: '#000a', borderRadius: 9 }}><Icon name="close" size={16} /></View>
              </Pressable>
            ))}
          </View>
        )}
        <Button icon="line-scan" title={pages.length ? `Scan more pages (${pages.length} so far)` : 'Scan pages'} disabled={!!busy} onPress={scan} />
        {pages.length > 0 && <Button icon="creation" title={busy === 'pages' ? (progress || 'AI is reading…') : `Read ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} with AI`} busy={busy === 'pages'} disabled={!!busy} onPress={readPages} />}
        {pages.length > 0 && !busy && <Button ghost title="Clear pages" onPress={() => setPages([])} />}
      </Card>
      <Card>
        <T bold>Paste answers</T>
        <T color={c.dim} size={12}>Any layout works: 1-B 2-C, ১. ক, or a table copied from a guide. The AI reads it.</T>
        <Input multiline placeholder="Paste the answers here" value={pasted} onChangeText={setPasted} style={{ minHeight: 110, textAlignVertical: 'top' }} />
        <Button icon="creation" title={busy === 'text' ? 'AI is reading…' : 'Add with AI'} busy={busy === 'text'} disabled={!pasted.trim() || !!busy} onPress={addText} />
      </Card>
      <Card>
        <T bold>Upload a file</T>
        <T color={c.dim} size={12}>PDF, photo or text file, even with many keys inside.</T>
        <Button ghost icon="file-upload-outline" title={busy === 'file' ? 'AI is reading the file…' : 'Choose file'} busy={busy === 'file'} disabled={!!busy} onPress={upload} />
      </Card>

      <T bold size={16}>{`Your library: ${exams.length} ${exams.length === 1 ? 'key' : 'keys'} · ${boards.length} ${boards.length === 1 ? 'board' : 'boards'} · ${new Set(exams.map(e => e.subject).filter(Boolean)).size} subjects`}</T>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button ghost icon="export-variant" title="Back up" disabled={!exams.length} onPress={backup} /></View>
        <View style={{ flex: 1 }}><Button ghost icon="import" title="Restore" onPress={restore} /></View>
      </View>
      {exams.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Select label="Board" value={fBoard} options={boards} allLabel="All boards" onChange={v => { setFBoard(v); setFSubject(''); }} /></View>
          <View style={{ flex: 1 }}><Select label="Subject" value={fSubject} options={subjects} allLabel="All subjects" onChange={setFSubject} /></View>
        </View>
      )}
      {groups.map(g => (
        <View key={g} style={{ gap: 8 }}>
          <T bold color={c.purple}>{g}</T>
          {shown.filter(e => (e.board || 'No board') === g).map(e => (
            <Card key={e.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <T bold>{e.title}</T>
                <T color={c.dim} size={12}>{line(e)}</T>
              </View>
              <Pressable accessibilityLabel="Delete key" hitSlop={10} onPress={() => Alert.alert('Delete this key?', `${e.title} and its results will be removed.`,
                [{ text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { deleteExam(e.id); refresh(n => n + 1); } }])}>
                <Icon name="trash-can-outline" color={c.dim} />
              </Pressable>
            </Card>
          ))}
        </View>
      ))}
    </>
  );
}
