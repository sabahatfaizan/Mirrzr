import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, FadeIn, Icon, Press, Select, T, Title, c, stagger } from '../ui';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { deleteExam, exportAsLibrary, listExams } from '../db';

export default function Keys({ add }: { add: () => void }) {
  const [board, setBoard] = useState('');
  const [subject, setSubject] = useState('');
  const [, refresh] = useState(0);
  const exams = listExams().filter(e => !e.code);
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  const shown = exams.filter(e => (!board || e.board === board) && (!subject || e.subject === subject));
  const groups = uniq(shown.map(e => e.board || 'No board'));

  const exportPapers = async () => {
    try {
      const f = new File(Paths.cache, 'library-entries.json');
      if (!f.exists) f.create();
      f.write(JSON.stringify(exportAsLibrary(), null, 1));
      await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: 'Library entries' });
    } catch (e) { Alert.alert('Could not export', (e as Error).message); }
  };

  return (
    <>
      <Title>My keys</Title>
      <Button icon="plus" title="Add answers" onPress={add} />
      {exams.length > 0 && <Button ghost icon="export-variant" title="Export as library entries" onPress={exportPapers} />}
      <T color={c.dim} size={12}>Keys scanned on this phone. Export them, check the codes and levels, and paste them into library/library.json so every student gets them.</T>
      {!exams.length && (
        <FadeIn><Card style={{ alignItems: 'center', gap: 10, padding: 24 }}>
          <Icon name="key-outline" size={40} color={c.dim} />
          <T center color={c.dim}>No answers yet. Add them once, then just scan your papers.</T>
        </Card></FadeIn>
      )}
      {exams.length > 3 && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Select label="Board" value={board} options={uniq(exams.map(e => e.board))} allLabel="All" onChange={v => { setBoard(v); setSubject(''); }} /></View>
          <View style={{ flex: 1 }}><Select label="Subject" value={subject} options={uniq(exams.filter(e => !board || e.board === board).map(e => e.subject))} allLabel="All" onChange={setSubject} /></View>
        </View>
      )}
      {groups.map(g => (
        <View key={g} style={{ gap: 8 }}>
          {(groups.length > 1 || g !== 'No board') && <T bold color={c.purple}>{g}</T>}
          {shown.filter(e => (e.board || 'No board') === g).map((e, i) => (
            <FadeIn key={e.id} delay={stagger(i)}><Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <T bold>{e.title}</T>
                <T color={c.dim} size={12}>{[e.school, e.subject, e.year, `${e.total} Q`].filter(Boolean).join(' · ')}</T>
              </View>
              <Press label="Delete" hitSlop={12} onPress={() => Alert.alert('Delete this key?', `${e.title} and its results will be removed.`,
                [{ text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { deleteExam(e.id); refresh(n => n + 1); } }])}>
                <Icon name="trash-can-outline" color={c.dim} />
              </Press>
            </Card></FadeIn>
          ))}
        </View>
      ))}
    </>
  );
}
