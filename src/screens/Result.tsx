import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import Ask from './Ask';
import { tr } from '../i18n';
import { Button, Card, Options, T } from '../ui';
import { tone } from '../theme';
import { getKey, saveAttempt, type Exam, type Picks } from '../db';
import { score, status, type Status } from '../score.ts';

type Props = { exam: Exam; initial: Picks; initialUnclear: number[]; attemptId?: number; takenAt?: string; rescan: () => void };

export default function Result({ exam, initial, initialUnclear, attemptId, takenAt, rescan }: Props) {
  const key = useMemo(() => getKey(exam.id), [exam.id]);
  const [picks, setPicks] = useState<Picks>(initial);
  const [unclear, setUnclear] = useState(initialUnclear);
  const [filter, setFilter] = useState<Status[]>([]);
  const [id, setId] = useState(attemptId);
  const [saved, setSaved] = useState(!!attemptId);
  const [asking, setAsking] = useState<number>();
  const card = useRef<ComponentRef<typeof View>>(null);
  const r = score(key, picks, exam.total_q, exam.marks_per_q);
  const outOf = exam.total_q * exam.marks_per_q;
  const questions = Array.from({ length: exam.total_q }, (_, i) => i + 1)
    .filter(q => !filter.length || filter.includes(status(picks[q], key[q])));

  const pick = (q: number, l: 'A' | 'B' | 'C' | 'D') => {
    setPicks(p => ({ ...p, [q]: p[q] === l ? null : l }));
    setUnclear(u => u.filter(x => x !== q));
    setSaved(false);
  };
  const save = () => {
    const all: Picks = {};
    for (let q = 1; q <= exam.total_q; q++) all[q] = picks[q] ?? null;
    setId(saveAttempt(exam.id, r, all, unclear, id));
    setSaved(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };
  const share = async () => {
    try { await Sharing.shareAsync(await captureRef(card, { format: 'png' }), { mimeType: 'image/png' }); }
    catch (e) { Alert.alert('Could not share', (e as Error).message); }
  };
  const tiles = [
    ['✓', 'Correct', r.correct, tone.green], ['✗', 'Incorrect', r.incorrect, tone.red],
    ['»', 'Skipped', r.skipped, tone.cyan], ['◎', 'Accuracy', `${r.accuracy}%`, tone.green],
  ] as const;

  return (
    <>
      <T bold center size={20}>{exam.title}</T>
      <T dim center>{exam.subtitle}</T>
      <View ref={card} collapsable={false}>
      <Card style={{ alignItems: 'center' }}>
        <T bold>{exam.title}</T>
        <T bold size={44} color={tone.green}>{`${r.score}/${outOf}`}</T>
        <T dim>MARKS OBTAINED</T>
        <T dim size={12}>{new Date(takenAt ?? Date.now()).toLocaleDateString('en-GB')}</T>
      </Card>
      </View>
      <T bold size={17} color={tone.green}>Analysis Report</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {tiles.map(([icon, label, value, color]) => (
          <Card key={label} style={{ width: '48%' }}>
            <T color={color} size={20}>{icon}</T>
            <T bold size={22}>{value}</T>
            <T dim>{label}</T>
          </Card>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {(['correct', 'incorrect', 'skipped'] as const).map(s => (
          <Pressable key={s} accessibilityRole="checkbox" accessibilityState={{ checked: filter.includes(s) }}
            onPress={() => setFilter(f => (f.includes(s) ? f.filter(x => x !== s) : [...f, s]))} style={{ padding: 8 }}>
            <T>{`${filter.includes(s) ? '☑' : '☐'} ${tr(s[0].toUpperCase() + s.slice(1))}`}</T>
          </Pressable>
        ))}
      </View>
      {questions.map(q => {
        const s = status(picks[q], key[q]);
        const [label, color] = unclear.includes(q) ? ['Check photo', tone.yellow]
          : s === 'correct' ? ['Correct', tone.green] : s === 'incorrect' ? ['Incorrect', tone.red] : ['Skipped', tone.orange];
        return (
          <Card key={q}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T bold>{`${tr('Question')} ${q}`}</T>
              <T color={color}>{label}</T>
            </View>
            <Options picked={picks[q]} answer={key[q]} onPick={l => pick(q, l)} />
            {s === 'incorrect' && <Button ghost title="Ask about this question" onPress={() => setAsking(asking === q ? undefined : q)} />}
            {s === 'incorrect' && asking === q && <Ask q={q} picked={picks[q]!} answer={key[q]} />}
          </Card>
        );
      })}
      <Button title={saved ? 'Saved' : 'Save attempt'} disabled={saved} onPress={save} />
      <Button ghost title="Re-scan" onPress={rescan} />
      <Button ghost title="Share result" onPress={share} />
    </>
  );
}
