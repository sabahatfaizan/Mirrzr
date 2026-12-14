import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Input, T } from './src/ui';
import { useTheme, tone } from './src/theme';
import { getAnswers, getSetting, listAttempts, listExams, setSetting, weakQuestions, type Exam, type Picks } from './src/db';
import NewExam from './src/screens/NewExam';
import Scan from './src/screens/Scan';
import Result from './src/screens/Result';

type Route =
  | { name: 'home' | 'new' | 'performance' | 'settings' }
  | { name: 'exams'; scan?: boolean }
  | { name: 'scan'; exam: Exam }
  | { name: 'result'; exam: Exam; picks: Picks; unclear: number[]; attemptId?: number; takenAt?: string };

function Settings({ changed }: { changed: () => void }) {
  const [url, setUrl] = useState(getSetting('url'));
  const [token, setToken] = useState(getSetting('token'));
  return (
    <>
    <Button ghost title={getSetting('lang') === 'bn' ? 'Use English labels' : 'বাংলা লেবেল'} onPress={() => { setSetting('lang', getSetting('lang') === 'bn' ? 'en' : 'bn'); changed(); }} />
    <Card>
      <T bold>Scanning server</T>
      <Input placeholder="https://….supabase.co/functions/v1/read-sheet" autoCapitalize="none" value={url}
        onChangeText={v => { setUrl(v); setSetting('url', v.trim()); }} />
      <Input placeholder="App token" autoCapitalize="none" secureTextEntry value={token}
        onChangeText={v => { setToken(v); setSetting('token', v.trim()); }} />
      <T dim>Saved as you type. Photos are sent only to this address.</T>
    </Card>
    </>
  );
}

export default function App() {
  const t = useTheme();
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const [, setLang] = useState(0);
  const route = stack[stack.length - 1];
  const go = (r: Route) => setStack(s => [...s, r]);
  const back = () => setStack(s => s.slice(0, -1));
  const tab = (r: Route) => setStack(r.name === 'home' ? [r] : [{ name: 'home' }, r]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length < 2) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [stack.length]);

  const exams = route.name === 'exams' || route.name === 'performance' ? listExams() : [];

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
        <StatusBar style="auto" />
        <ScrollView key={stack.length + route.name} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
          {route.name === 'home' && (
            <>
              <T bold size={24}>MCQ Grader</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {([['＋', 'New Exam', { name: 'new' }], ['≡', 'My Exams', { name: 'exams' }], ['◉', 'Scan Sheet', { name: 'exams', scan: true }],
                  ['↗', 'Performance', { name: 'performance' }], ['⚙', 'Settings', { name: 'settings' }]] as [string, string, Route][]).map(([icon, label, r]) => (
                  <Pressable key={label} onPress={() => go(r)} style={{ width: '48%' }}>
                    <Card style={{ alignItems: 'center', paddingVertical: 28 }}><T size={28} color={tone.green}>{icon}</T><T bold>{label}</T></Card>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          {route.name === 'new' && <NewExam done={back} />}
          {route.name === 'settings' && <Settings changed={() => setLang(n => n + 1)} />}
          {route.name === 'scan' && <Scan exam={route.exam} done={(picks, unclear) => go({ name: 'result', exam: route.exam, picks, unclear })} />}
          {route.name === 'result' && (
            <Result exam={route.exam} initial={route.picks} initialUnclear={route.unclear} attemptId={route.attemptId} takenAt={route.takenAt}
              rescan={() => setStack(s => [...s.filter(x => x.name !== 'result' && x.name !== 'scan'), { name: 'scan', exam: route.exam }])} />
          )}
          {route.name === 'exams' && (
            <>
              <T bold size={20}>{route.scan ? 'Pick an exam to scan' : 'My Exams'}</T>
              {!exams.length && <Button title="Create your first exam" onPress={() => go({ name: 'new' })} />}
              {exams.map(e => (
                <Card key={e.id}>
                  <T bold>{e.title}</T>
                  <T dim>{`${e.subject} · ${e.total_q} questions`}</T>
                  <Button title="Scan sheet" onPress={() => go({ name: 'scan', exam: e })} />
                  {!route.scan && listAttempts(e.id).map(a => (
                    <Pressable key={a.id} style={{ paddingVertical: 8 }}
                      onPress={() => go({ name: 'result', exam: e, ...getAnswers(a.id), attemptId: a.id, takenAt: a.taken_at })}>
                      <T>{`${new Date(a.taken_at).toLocaleDateString('en-GB')}  ·  ${a.score}/${e.total_q * e.marks_per_q}  ·  ${Math.round((a.correct / e.total_q) * 100)}%`}</T>
                    </Pressable>
                  ))}
                </Card>
              ))}
            </>
          )}
          {route.name === 'performance' && (
            <>
              <T bold size={20}>Performance</T>
              {!exams.length && <T dim>Save an attempt to see your progress.</T>}
              {exams.map(e => {
                const attempts = listAttempts(e.id).reverse();
                if (!attempts.length) return null;
                const weak = weakQuestions(e.id);
                return (
                  <Card key={e.id}>
                    <T bold>{`${e.subject || 'No subject'} · ${e.title}`}</T>
                    {attempts.map(a => {
                      const pct = Math.round((a.correct / e.total_q) * 100);
                      return (
                        <View key={a.id}>
                          <T size={12} dim>{`${pct}%`}</T>
                          <View style={{ height: 8, width: `${pct}%`, backgroundColor: tone.green, borderRadius: 4 }} />
                        </View>
                      );
                    })}
                    {weak.length > 0 && <T dim>{`Missed twice or more: ${weak.map(w => 'Q' + w.q).join(', ')}`}</T>}
                  </Card>
                );
              })}
            </>
          )}
        </ScrollView>
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: t.line }}>
          {([['home', 'Dashboard'], ['exams', 'Exams'], ['performance', 'Performance'], ['settings', 'Settings']] as const).map(([name, label]) => (
            <Pressable key={name} onPress={() => tab({ name })} style={{ flex: 1, padding: 14, alignItems: 'center' }}>
              <T size={12} color={route.name === name ? tone.green : t.dim}>{label}</T>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
