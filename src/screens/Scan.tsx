import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Image, View } from 'react-native';
import { Button, Card, FadeIn, Icon, Press, Pulse, T, c, stagger } from '../ui';
import { ensureExam, getKey, saveAttempt, type Exam } from '../db';
import { capturePages, getPhotos, readSheet } from '../ai';
import { score } from '../score.ts';
import type { Letter, Picks } from '../score.ts';
import type { Paper } from '../library.ts';
import FindPaper from './FindPaper';

const OPTIONS: Letter[] = ['A', 'B', 'C', 'D'];

export default function Scan({ paper, done }: { paper?: Paper; done: (exam: Exam, attemptId: number) => void }) {
  const [exam, setExam] = useState<Exam | undefined>(() => (paper ? ensureExam(paper) : undefined));
  const [images, setImages] = useState<string[]>([]);
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState(false);
  const [readingStatus, setReadingStatus] = useState('');
  const scanLine = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!busy) { scanLine.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(scanLine, { toValue: 1, duration: 1150, useNativeDriver: true }),
      Animated.timing(scanLine, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [busy]);
  const [review, setReview] = useState(false);
  const [picks, setPicks] = useState<Picks>({});
  const [unclear, setUnclear] = useState<number[]>([]);

  const choosePaper = (p: Paper, pages: string[]) => {
    setExam(ensureExam(p));
    setImages(pages.slice(0, 4));
    setReview(false);
  };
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
    setReport('');
    setReview(true);
  };
  const check = async () => {
    if (!exam || !images.length) return;
    setBusy(true);
    try {
      const result = await readSheet(images, exam.total, [exam.title, exam.board, exam.year].filter(Boolean).join(', '), stage => setReadingStatus(stage === 'first' ? 'Pass 1 of 2 · reading the whole pages' : stage === 'second' ? 'Pass 2 of 2 · checking enlarged strips' : 'Comparing both readings'));
      setPicks(result.picks);
      setUnclear(result.unclear);
      setReport(result.checked ? `${result.agreed} of ${exam.total} answers came out the same in two separate readings.` : result.note);
      setReview(true);
    } catch (e) { Alert.alert('Could not read the photos', (e as Error).message); }
    finally { setBusy(false); setReadingStatus(''); }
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

  if (!exam) return <FindPaper onPick={choosePaper} />;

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
          {report ? <T color={c.dim} size={12}>{report}</T> : null}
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
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: 9, borderWidth: 1.5, borderColor: on ? c.lime : c.line, backgroundColor: on ? c.limeSoft : c.bar }}>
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
        <T bold>Scan every page of your paper</T>
        <T color={c.dim} size={12}>{`${exam.code ? `Paper code ${exam.code} · ` : ''}${exam.total} questions. Keep each page flat and well lit, with all the question numbers visible.`}</T>
      </Card>
      <Press onPress={take} disabled={busy} label="Take photo of answer sheet" pressed={0.97}>
        <Card style={{ alignItems: 'center', paddingVertical: 34, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.lime }}>
          {images.length ? <Icon name="camera-plus-outline" size={48} color={c.lime} /> : <Pulse><Icon name="camera-outline" size={52} color={c.lime} /></Pulse>}
          <T color={c.dim} size={12}>{images.length ? 'Tap to add another page' : 'Take a photo'}</T>
        </Card>
      </Press>
      {busy && <T size={12} color={c.lime}>{readingStatus || 'Preparing the two-pass check…'}</T>}
      {images.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {images.map((b, i) => (
            <FadeIn key={i} y={6}><Press label={`Remove page ${i + 1}`} onPress={() => setImages(p => p.filter((_, j) => j !== i))}>
              <View style={{ width: 80, height: 106, borderRadius: 8, overflow: 'hidden' }}>
                <Image source={{ uri: `data:image/jpeg;base64,${b}` }} style={{ width: 80, height: 106 }} />
                {busy && <Animated.View style={{ position: 'absolute', left: 0, right: 0, height: 3, backgroundColor: c.lime, shadowColor: c.lime, shadowOpacity: 0.9, shadowRadius: 7, elevation: 6, transform: [{ translateY: scanLine.interpolate({ inputRange: [0, 1], outputRange: [0, 103] }) }] }} />}
              </View>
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
