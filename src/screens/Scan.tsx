import { useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { Button, Card, FadeIn, Icon, Press, Pulse, Select, T, Title, c, stagger } from '../ui';
import { getKey, listExams, saveAttempt, type Exam } from '../db';
import { capturePages, getPhotos, readSheet } from '../ai';
import { score } from '../score.ts';
import type { Letter, Picks } from '../score.ts';

const OPTIONS: Letter[] = ['A', 'B', 'C', 'D'];

export default function Scan({ done, addKeys }: { done: (exam: Exam, attemptId: number) => void; addKeys: () => void }) {
  const exams = listExams();
  const [exam, setExam] = useState<Exam | undefined>(exams.length === 1 ? exams[0] : undefined);
  const [board, setBoard] = useState('');
  const [subject, setSubject] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [picks, setPicks] = useState<Picks>({});
  const [unclear, setUnclear] = useState<number[]>([]);
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();

  const take = async () => {
    try {
      const r = await capturePages(Math.max(1, 4 - images.length));
      setImages(i => [...i, ...r.pages].slice(0, 4));
    } catch (e) { Alert.alert('Camera problem', (e as Error).message); }
  };
  const gallery = async () => {
    try {
      const pages = await getPhotos(Math.max(1, 4 - images.length));
      if (pages.length) setImages(i => [...i, ...pages].slice(0, 4));
    } catch (e) { Alert.alert('Photo problem', (e as Error).message); }
  };
  const beginManual = () => {
    const blank: Picks = {};
    for (let q = 1; q <= exam!.total; q++) blank[q] = null;
    setPicks(blank);
    setUnclear([]);
    setReview(true);
  };
  const check = async () => {
    if (!exam || !images.length) return;
    setBusy(true);
    try {
      const result = await readSheet(images, exam.total);
      setPicks(result.picks);
      setUnclear(result.unclear);
      setReview(true);
    } catch (e) { Alert.alert('Could not read the photos', (e as Error).message); }
    finally { setBusy(false); }
  };
  const choose = (q: number, value: Letter) => {
    setPicks(p => ({ ...p, [q]: p[q] === value ? null : value }));
    setUnclear(u => u.filter(n => n !== q));
  };
  const finish = () => {
    if (!exam) return;
    const missing = Array.from({ length: exam.total }, (_, i) => i + 1).filter(q => picks[q] == null);
    if (missing.length) {
      Alert.alert('Some answers are blank', `${missing.length} question(s) are blank. They will count as skipped. Continue?`,
        [{ text: 'Review', style: 'cancel' }, { text: 'Save result', onPress: () => save() }]);
    } else save();
  };
  const save = () => {
    if (!exam) return;
    const cleanUnclear = unclear.filter(q => picks[q] == null);
    const correct = score(getKey(exam.id), picks, exam.total).correct;
    done(exam, saveAttempt(exam.id, correct, picks, cleanUnclear));
  };

  if (!exams.length) return (
    <FadeIn><Card style={{ alignItems: 'center', gap: 16, padding: 28 }}>
      <Pulse><Icon name="key-outline" size={44} color={c.purple} /></Pulse>
      <T center>Add the answers first. Then scanning a paper takes one tap.</T>
      <Button icon="plus" title="Add answers" onPress={addKeys} />
    </Card></FadeIn>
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
        {list.map((e, i) => (
          <FadeIn key={e.id} delay={stagger(i)}><Press onPress={() => setExam(e)} pressed={0.98}>
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <T bold size={16}>{e.title}</T>
                <T color={c.dim} size={12}>{[e.board, e.school, e.subject, e.year, `${e.total} Q`].filter(Boolean).join(' · ')}</T>
              </View>
              <Icon name="chevron-right" color={c.dim} />
            </Card>
          </Press></FadeIn>
        ))}
      </>
    );
  }

  if (review) {
    const selected = Object.values(picks).filter(Boolean).length;
    return (
      <>
        <Press onPress={() => setReview(false)} label="Back to photos" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="chevron-left" size={22} color={c.dim} />
          <T bold size={17} style={{ flex: 1 }}>Review your answers</T>
        </Press>
        <Card>
          <T bold size={17}>Verify every selection</T>
          <T color={c.dim} size={12}>AI readings are suggestions. Tap A, B, C or D to correct them. Tap a selected option again to clear it. Blank answers count as skipped.</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T color={c.mint}>{selected} / {exam.total} selected</T>
            <T color={unclear.length ? c.yellow : c.dim}>{unclear.length} need attention</T>
          </View>
        </Card>
        {Array.from({ length: exam.total }, (_, i) => i + 1).map((q, i) => (
          <FadeIn key={q} delay={stagger(i)} y={4}>
            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T bold>Question {q}</T>
                <T size={11} color={unclear.includes(q) ? c.yellow : picks[q] ? c.mint : c.dim}>
                  {unclear.includes(q) ? 'AI unsure — verify' : picks[q] ? 'Selected' : 'Blank'}
                </T>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {OPTIONS.map(letter => {
                  const on = picks[q] === letter;
                  return <Press key={letter} onPress={() => choose(q, letter)} label={`Question ${q}, option ${letter}`} role="radio" state={{ selected: on }}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: 9, borderWidth: 1.5, borderColor: on ? c.purple : c.line, backgroundColor: on ? c.purpleSoft : c.bar }}>
                    <T bold color={on ? '#d8b9ff' : c.text}>{letter}</T>
                  </Press>;
                })}
              </View>
              {picks[q] && <Press onPress={() => { setPicks(p => ({ ...p, [q]: null })); }} label={`Clear question ${q}`}><T color={c.dim} size={11}>Clear selection</T></Press>}
            </Card>
          </FadeIn>
        ))}
        <Button icon="check-decagram-outline" title="Confirm answers & calculate score" onPress={finish} />
        <Button ghost title="Back to photos" onPress={() => setReview(false)} />
      </>
    );
  }

  return (
    <>
      <Press onPress={() => { setExam(undefined); setImages([]); setReview(false); }} label="Change exam" pressed={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="chevron-left" size={22} color={c.dim} />
        <T bold size={17} style={{ flex: 1 }}>{exam.title}</T>
      </Press>
      <Card style={{ gap: 6 }}>
        <T bold>Use ordinary photos</T>
        <T color={c.dim} size={12}>No CamScanner required. Photograph the paper directly or choose existing photos. Keep the whole page visible, flat and well lit.</T>
      </Card>
      <Press onPress={take} disabled={busy} label="Take photo of answer sheet" pressed={0.97}>
        <Card style={{ alignItems: 'center', paddingVertical: 34, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.purple }}>
          {images.length ? <Icon name="camera-plus-outline" size={48} color={c.purple} /> : <Pulse><Icon name="camera-outline" size={52} color={c.purple} /></Pulse>}
          <T color={c.dim} size={12}>{images.length ? 'Tap to add another page' : 'Take a photo'}</T>
        </Card>
      </Press>
      {images.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {images.map((b, i) => (
            <FadeIn key={i} y={6}><Press label={`Remove page ${i + 1}`} onPress={() => setImages(p => p.filter((_, j) => j !== i))}>
              <Image source={{ uri: `data:image/jpeg;base64,${b}` }} style={{ width: 80, height: 106, borderRadius: 8 }} />
              <View style={{ position: 'absolute', top: 2, right: 2, backgroundColor: '#000a', borderRadius: 9 }}><Icon name="close" size={16} /></View>
            </Press></FadeIn>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button ghost icon="image-multiple-outline" title="Gallery" disabled={busy} onPress={gallery} /></View>
        <View style={{ flex: 2 }}><Button icon="creation-outline" title={busy ? 'Reading…' : 'Read answers'} busy={busy} disabled={!images.length} onPress={check} /></View>
      </View>
      <Button ghost icon="pencil-outline" title="Enter answers manually" onPress={beginManual} />
    </>
  );
}
