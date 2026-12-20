import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Button, Card, Icon, Input, Select, T, Title, c } from '../ui';
import { deleteExam, listExams, saveSets } from '../db';
import { pickKeyFile, readKeys, readKeysText } from '../ai';
import { BOARDS, SUBJECTS } from '../data';
import type { FoundSet } from '../extract.ts';

const line = (e: { board: string; school: string; subject: string; year: string; total: number }) =>
  [e.school, e.subject, e.year, `${e.total} questions`].filter(Boolean).join(' · ');

export default function Keys() {
  const [board, setBoard] = useState('');
  const [subject, setSubject] = useState('');
  const [school, setSchool] = useState('');
  const [pasted, setPasted] = useState('');
  const [busy, setBusy] = useState<'file' | 'text' | null>(null);
  const [fBoard, setFBoard] = useState('');
  const [fSubject, setFSubject] = useState('');
  const [, refresh] = useState(0);
  const exams = listExams();

  const review = (sets: FoundSet[], after?: () => void) => {
    const good = sets.filter(s => !s.missing.length);
    const bad = sets.filter(s => s.missing.length);
    const skipped = bad.map(s => `${s.title}: could not read Q${s.missing.join(', ')}`).join('\n');
    if (!good.length) return Alert.alert('No complete answer key found', skipped || 'Check that it shows question numbers and answers.');
    Alert.alert(`Found ${good.length} answer ${good.length === 1 ? 'key' : 'keys'}`,
      good.map(s => `• ${[s.board, s.school, s.title, s.year].filter(Boolean).join(' · ')} (${s.total} Q)`).join('\n') + (skipped ? `\n\nNot saved:\n${skipped}` : ''),
      [{ text: 'Cancel' }, { text: 'Save', onPress: () => { saveSets(good); after?.(); refresh(n => n + 1); } }]);
  };
  const run = async (kind: 'file' | 'text', job: () => Promise<FoundSet[] | null>, after?: () => void) => {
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

      {exams.length > 0 && (
        <>
          <T bold size={16}>Saved keys</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Select label="Board" value={fBoard} options={boards} allLabel="All boards" onChange={v => { setFBoard(v); setFSubject(''); }} /></View>
            <View style={{ flex: 1 }}><Select label="Subject" value={fSubject} options={subjects} allLabel="All subjects" onChange={setFSubject} /></View>
          </View>
        </>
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
