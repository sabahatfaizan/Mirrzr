import { useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import { Button, Card, Icon, Select, T, Title, c } from '../ui';
import { getKey, listExams, saveAttempt, type Exam } from '../db';
import { getPhoto, readSheet, scanPages } from '../ai';
import { score } from '../score.ts';

export default function Scan({ done, addKeys }: { done: (exam: Exam, attemptId: number) => void; addKeys: () => void }) {
  const [exam, setExam] = useState<Exam>();
  const [board, setBoard] = useState('');
  const [subject, setSubject] = useState('');
  const [school, setSchool] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const exams = listExams();

  const add = async (camera: boolean) => {
    try {
      if (camera) {
        const pages = await scanPages(Math.max(1, 4 - images.length));
        setImages(i => [...i, ...pages].slice(0, 4));
        return;
      }
      const img = await getPhoto(false);
      if (img) setImages(i => [...i, img]);
    } catch (e) { Alert.alert('Photo failed', (e as Error).message); }
  };
  const check = async () => {
    if (!exam) return;
    setBusy(true);
    try {
      const { picks, unclear } = await readSheet(images, exam.total);
      const finish = () => done(exam, saveAttempt(exam.id, score(getKey(exam.id), picks, exam.total).correct, picks, unclear));
      if (unclear.length > exam.total * 0.15)
        Alert.alert('Photo is hard to read', `${unclear.length} answers are unclear. Retake it flat, in good light and closer.`,
          [{ text: 'Retake', onPress: () => setImages([]) }, { text: 'Show result anyway', onPress: finish }]);
      else finish();
    } catch (e) { Alert.alert('Scan failed', (e as Error).message); }
    finally { setBusy(false); }
  };

  if (!exams.length) return (
    <Card style={{ alignItems: 'center', gap: 14, padding: 28 }}>
      <Icon name="file-document-outline" size={44} color={c.purple} />
      <T center>Upload your answer keys first. Then you only need to scan.</T>
      <Button title="Upload answer keys" onPress={addKeys} />
    </Card>
  );

  if (!exam) {
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
    const byBoard = exams.filter(e => !board || e.board === board);
    const bySubject = byBoard.filter(e => !subject || e.subject === subject);
    const list = bySubject.filter(e => !school || e.school === school);
    return (
      <>
        <Title>Which exam is this?</Title>
        <Select label="Board" value={board} options={uniq(exams.map(e => e.board))} allLabel="All boards" onChange={v => { setBoard(v); setSubject(''); setSchool(''); }} />
        <Select label="Subject" value={subject} options={uniq(byBoard.map(e => e.subject))} allLabel="All subjects" onChange={v => { setSubject(v); setSchool(''); }} />
        {uniq(bySubject.map(e => e.school)).length > 0 && <Select label="School" value={school} options={uniq(bySubject.map(e => e.school))} allLabel="All schools" onChange={setSchool} />}
        <T color={c.dim} size={12}>{`${list.length} ${list.length === 1 ? 'exam' : 'exams'}`}</T>
        {list.map(e => (
          <Pressable key={e.id} onPress={() => setExam(e)}>
            <Card>
              <T bold size={16}>{e.title}</T>
              <T color={c.dim} size={12}>{[e.board, e.school, e.subject, e.year, `${e.total} questions`].filter(Boolean).join(' · ')}</T>
            </Card>
          </Pressable>
        ))}
      </>
    );
  }

  return (
    <>
      <Title>{exam.title}</Title>
      <Pressable onPress={() => add(true)} disabled={busy}>
        <Card style={{ alignItems: 'center', paddingVertical: 36, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.purple }}>
          <Icon name="camera-outline" size={48} color={c.purple} />
          <T bold size={16}>{images.length ? 'Add another page' : 'Scan your answer paper'}</T>
          <T color={c.dim} size={12}>Flat, well lit, all question numbers visible</T>
        </Card>
      </Pressable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {images.map((b, i) => <Image key={i} source={{ uri: `data:image/jpeg;base64,${b}` }} style={{ width: 90, height: 120, borderRadius: 8 }} />)}
      </View>
      <Button ghost icon="image-outline" title="Choose from gallery" disabled={busy} onPress={() => add(false)} />
      {images.length > 0 && <Button ghost icon="close" title="Clear photos" disabled={busy} onPress={() => setImages([])} />}
      <Button icon="check-decagram-outline" title={busy ? 'AI is checking your paper…' : 'Check my paper'} busy={busy} disabled={!images.length || images.length > 4} onPress={check} />
    </>
  );
}
