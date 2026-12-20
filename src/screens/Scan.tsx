import { useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import { Button, Card, Icon, Select, T, Title, c } from '../ui';
import { getKey, listExams, saveAttempt, type Exam } from '../db';
import { capturePages, getPhoto, readSheet } from '../ai';
import { score } from '../score.ts';

export default function Scan({ done, addKeys }: { done: (exam: Exam, attemptId: number) => void; addKeys: () => void }) {
  const exams = listExams();
  const [exam, setExam] = useState<Exam | undefined>(exams.length === 1 ? exams[0] : undefined);
  const [board, setBoard] = useState('');
  const [subject, setSubject] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();

  const take = async () => {
    try {
      const r = await capturePages(Math.max(1, 4 - images.length));
      setImages(i => [...i, ...r.pages].slice(0, 4));
      if (r.fallback && r.pages.length) Alert.alert('Basic camera used', 'The page scanner could not start on this phone, so the normal camera took this photo. Keep the paper flat and well lit.');
    } catch (e) { Alert.alert('Camera problem', (e as Error).message); }
  };
  const gallery = async () => {
    try {
      const img = await getPhoto(false);
      if (img) setImages(i => [...i, img].slice(0, 4));
    } catch (e) { Alert.alert('Photo problem', (e as Error).message); }
  };
  const check = async () => {
    if (!exam) return;
    setBusy(true);
    try {
      const { picks, unclear } = await readSheet(images, exam.total);
      const finish = () => done(exam, saveAttempt(exam.id, score(getKey(exam.id), picks, exam.total).correct, picks, unclear));
      if (unclear.length > exam.total * 0.15)
        Alert.alert('Hard to read', `${unclear.length} answers are unclear. Retake it flat, in good light and closer.`,
          [{ text: 'Retake', onPress: () => setImages([]) }, { text: 'Show anyway', onPress: finish }]);
      else finish();
    } catch (e) { Alert.alert('Could not check', (e as Error).message); }
    finally { setBusy(false); }
  };

  if (!exams.length) return (
    <Card style={{ alignItems: 'center', gap: 14, padding: 28 }}>
      <Icon name="key-outline" size={44} color={c.purple} />
      <T center>Add the answers first. Then scanning a paper takes one tap.</T>
      <Button icon="plus" title="Add answers" onPress={addKeys} />
    </Card>
  );

  if (!exam) {
    const byBoard = exams.filter(e => !board || e.board === board);
    const list = byBoard.filter(e => !subject || e.subject === subject);
    return (
      <>
        <Title>Which exam?</Title>
        {exams.length > 3 && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Select label="Board" value={board} options={uniq(exams.map(e => e.board))} allLabel="All" onChange={v => { setBoard(v); setSubject(''); }} /></View>
            <View style={{ flex: 1 }}><Select label="Subject" value={subject} options={uniq(byBoard.map(e => e.subject))} allLabel="All" onChange={setSubject} /></View>
          </View>
        )}
        {list.map(e => (
          <Pressable key={e.id} onPress={() => setExam(e)}>
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <T bold size={16}>{e.title}</T>
                <T color={c.dim} size={12}>{[e.board, e.school, e.subject, e.year, `${e.total} Q`].filter(Boolean).join(' · ')}</T>
              </View>
              <Icon name="chevron-right" color={c.dim} />
            </Card>
          </Pressable>
        ))}
      </>
    );
  }

  return (
    <>
      <Pressable onPress={() => { setExam(undefined); setImages([]); }} accessibilityLabel="Change exam" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="chevron-left" size={22} color={c.dim} />
        <T bold size={17} style={{ flex: 1 }}>{exam.title}</T>
      </Pressable>
      <Pressable onPress={take} disabled={busy} accessibilityRole="button" accessibilityLabel="Scan your paper">
        <Card style={{ alignItems: 'center', paddingVertical: 40, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.purple }}>
          <Icon name="camera-outline" size={52} color={c.purple} />
          <T color={c.dim} size={12}>{images.length ? 'Tap to add another page' : 'Tap to scan your paper'}</T>
        </Card>
      </Pressable>
      {images.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {images.map((b, i) => (
            <Pressable key={i} accessibilityLabel={`Remove page ${i + 1}`} onPress={() => setImages(p => p.filter((_, j) => j !== i))}>
              <Image source={{ uri: `data:image/jpeg;base64,${b}` }} style={{ width: 80, height: 106, borderRadius: 8 }} />
              <View style={{ position: 'absolute', top: 2, right: 2, backgroundColor: '#000a', borderRadius: 9 }}><Icon name="close" size={16} /></View>
            </Pressable>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button ghost icon="image-outline" title="Gallery" disabled={busy} onPress={gallery} /></View>
        <View style={{ flex: 2 }}><Button icon="check-decagram-outline" title={busy ? 'Checking…' : 'Check'} busy={busy} disabled={!images.length} onPress={check} /></View>
      </View>
    </>
  );
}
