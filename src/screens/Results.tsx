import { useState } from 'react';
import { View } from 'react-native';
import { Card, FadeIn, Icon, Press, Select, T, Title, c, stagger } from '../ui';
import { listAttempts, type Exam } from '../db';

export default function Results({ open }: { open: (exam: Exam, attemptId: number) => void }) {
  const [board, setBoard] = useState('');
  const [subject, setSubject] = useState('');
  const all = listAttempts();
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  return (
    <>
      <Title>Results</Title>
      {!all.length && (
        <FadeIn><Card style={{ alignItems: 'center', gap: 10, padding: 24 }}>
          <Icon name="clipboard-check-outline" size={40} color={c.dim} />
          <T center color={c.dim}>Nothing checked yet.</T>
        </Card></FadeIn>
      )}
      {all.length > 3 && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Select label="Board" value={board} options={uniq(all.map(a => a.board))} allLabel="All" onChange={v => { setBoard(v); setSubject(''); }} /></View>
          <View style={{ flex: 1 }}><Select label="Subject" value={subject} options={uniq(all.filter(a => !board || a.board === board).map(a => a.subject))} allLabel="All" onChange={setSubject} /></View>
        </View>
      )}
      {all.filter(a => (!board || a.board === board) && (!subject || a.subject === subject)).map((a, i) => (
        <FadeIn key={a.attemptId} delay={stagger(i)}><Press onPress={() => open(a, a.attemptId)} pressed={0.98}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, gap: 3 }}>
              <T bold>{a.title}</T>
              <T size={12} color={c.dim}>{[a.board, a.subject, new Date(a.takenAt).toLocaleDateString('en-GB')].filter(Boolean).join(' · ')}</T>
            </View>
            <T bold size={20} color={c.green}>{`${a.correct}/${a.total}`}</T>
          </Card>
        </Press></FadeIn>
      ))}
    </>
  );
}
