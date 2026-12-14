import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Button, Card, Chips, Icon, Input, T, Title, c } from '../ui';
import { deleteExam, listExams, saveSets } from '../db';
import { pickKeyFile, readKeys } from '../ai';

export default function Keys() {
  const [board, setBoard] = useState('');
  const [school, setSchool] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const [, refresh] = useState(0);
  const exams = listExams();

  const upload = async () => {
    try {
      const file = await pickKeyFile();
      if (!file) return;
      setBusy(true);
      const sets = await readKeys(file.block, board, school);
      const good = sets.filter(s => !s.missing.length);
      const bad = sets.filter(s => s.missing.length);
      const skipped = bad.map(s => `${s.title}: could not read Q${s.missing.join(', ')}`).join('\n');
      if (!good.length) return Alert.alert('No complete answer key found', skipped || 'Check that the file shows question numbers and answers.');
      Alert.alert(`Found ${good.length} answer ${good.length === 1 ? 'key' : 'keys'}`,
        good.map(s => `• ${[s.board, s.school, s.title, s.year].filter(Boolean).join(' · ')} (${s.total} Q)`).join('\n') + (skipped ? `\n\nNot saved:\n${skipped}` : ''),
        [{ text: 'Cancel' }, { text: 'Save', onPress: () => { saveSets(good); refresh(n => n + 1); } }]);
    } catch (e) { Alert.alert('Upload failed', (e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Title>Answer Keys</Title>
      <Card>
        <T bold>Upload answers</T>
        <T color={c.dim}>A PDF, photo or text file. Board and school below are used when the file doesn't name them.</T>
        <Input placeholder="Board (e.g. Dhaka Board)" value={board} onChangeText={setBoard} />
        <Input placeholder="School" value={school} onChangeText={setSchool} />
        <Button icon="file-upload-outline" title={busy ? 'AI is reading the file…' : 'Choose file'} busy={busy} onPress={upload} />
      </Card>
      <Chips all="All Boards" values={exams.map(e => e.board)} value={filter} set={setFilter} />
      {exams.filter(e => !filter || e.board === filter).map(e => (
        <Card key={e.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, gap: 3 }}>
            <T bold>{e.title}</T>
            <T color={c.dim} size={12}>{[e.board, e.school, e.subject, e.year, `${e.total} questions`].filter(Boolean).join(' · ')}</T>
          </View>
          <Pressable accessibilityLabel="Delete key" hitSlop={10} onPress={() => Alert.alert('Delete this key?', `${e.title} and its results will be removed.`,
            [{ text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { deleteExam(e.id); refresh(n => n + 1); } }])}>
            <Icon name="trash-can-outline" color={c.dim} />
          </Pressable>
        </Card>
      ))}
    </>
  );
}
