import { useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { Button, Card, FadeIn, Icon, Press, T, c, stagger, useCount, type IconName } from '../ui';
import { getAttempt, getKey, type Exam } from '../db';
import { score, status, type Status } from '../score.ts';

const two = (n: number) => String(n).padStart(2, '0');

export default function Result({ exam, attemptId, scanAgain }: { exam: Exam; attemptId: number; scanAgain: () => void }) {
  const [filter, setFilter] = useState<Status[]>([]);
  const key = getKey(exam.id);
  const { picks, unclear, takenAt } = getAttempt(attemptId);
  const r = score(key, picks, exam.total);
  const shown = useCount(r.correct);
  const bar = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(bar, { toValue: 1, duration: 850, useNativeDriver: false }).start(); }, []);
  const questions = Array.from({ length: exam.total }, (_, i) => i + 1).filter(q => !filter.length || filter.includes(status(picks[q], key[q])));
  const tiles: [IconName, string, string, string][] = [
    ['check-circle', 'Correct', two(r.correct), c.green], ['close-circle', 'Incorrect', two(r.incorrect), c.red],
    ['skip-next-circle', 'Skipped', two(r.skipped), c.cyan], ['target', 'Accuracy', `${r.accuracy}%`, c.mint],
  ];

  return (
    <>
      <T bold center size={20}>{exam.title}</T>
      <T bold center size={13}>{[exam.board, exam.school, exam.year].filter(Boolean).join(' - ')}</T>
      <Card style={{ alignItems: 'center', paddingVertical: 22, borderWidth: 2, borderColor: c.lime }}>
        <View style={{ minWidth: 156, minHeight: 116, borderRadius: 24, borderWidth: 2, borderStyle: 'dashed', borderColor: c.lime, backgroundColor: c.limeSoft, alignItems: 'center', justifyContent: 'center', padding: 12, transform: [{ rotate: '-2deg' }] }}>
          <T bold size={38} color={c.lime}>{`${shown}/${exam.total}`}</T>
          <T size={11} bold color={c.lime}>SCORE</T>
        </View>
        <View style={{ height: 12, flexDirection: 'row', alignSelf: 'stretch', borderRadius: 7, overflow: 'hidden', backgroundColor: c.head, marginTop: 18 }}>
          <Animated.View style={{ width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${r.correct / exam.total * 100}%`] }), backgroundColor: c.lime }} />
          <Animated.View style={{ width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${r.incorrect / exam.total * 100}%`] }), backgroundColor: c.coral }} />
          <Animated.View style={{ width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${r.skipped / exam.total * 100}%`] }), backgroundColor: c.aqua }} />
        </View>
        <View style={{ height: 1, alignSelf: 'stretch', backgroundColor: c.line, marginVertical: 10 }} />
        <T size={13} color={c.dim}>{`Checked on ${new Date(takenAt).toLocaleDateString('en-GB')}`}</T>
      </Card>
      <Card>
        <T bold center size={17} color={c.green}>Analysis Report</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
          {tiles.map(([icon, label, value, color], i) => (
            <FadeIn key={label} delay={120 + i * 70} style={{ width: '48.5%' }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 8, backgroundColor: c.head }}>
              <Icon name={icon} size={30} color={color} />
              <View><T size={12}>{label}</T><T size={21}>{value}</T></View>
            </View></FadeIn>
          ))}
        </View>
      </Card>
      <Card style={{ flexDirection: 'row', justifyContent: 'space-around', padding: 6 }}>
        {(['correct', 'incorrect', 'skipped'] as const).map(s => {
          const on = filter.includes(s);
          return (
            <Press key={s} role="checkbox" state={{ checked: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6 }}
              onPress={() => setFilter(f => (on ? f.filter(x => x !== s) : [...f, s]))}>
              <Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={19} color={on ? c.blue : c.dim} />
              <T size={13}>{s[0].toUpperCase() + s.slice(1)}</T>
            </Press>
          );
        })}
      </Card>
      {questions.map((q, n) => {
        const s = status(picks[q], key[q]);
        const [label, color] = unclear.includes(q) ? ['Check photo', c.yellow]
          : s === 'correct' ? ['Correct', c.green] : s === 'incorrect' ? ['Incorrect', c.red] : ['Skipped', c.orange];
        return (
          <FadeIn key={q} delay={stagger(n)} y={10}><Card style={{ gap: 0 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <View style={{ backgroundColor: c.head, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 }}><T size={12}>{`Question ${q}`}</T></View>
              <T size={12} color={color}>{label}</T>
            </View>
            {(['A', 'B', 'C', 'D'] as const).map((l, i) => (
              <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
                  borderColor: picks[q] === l ? 'transparent' : c.text, backgroundColor: picks[q] !== l ? 'transparent' : l === key[q] ? c.lime : c.coral }}>
                  <T size={13} color={picks[q] === l ? '#0B1020' : c.text}>{l}</T>
                </View>
                {key[q] === l && <Icon name="check-bold" size={18} color={c.green} />}
              </View>
            ))}
          </Card></FadeIn>
        );
      })}
      <Button icon="camera-outline" title="Scan another" onPress={scanAgain} />
    </>
  );
}
