import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Icon, Input, Logo, Select, T, Title, c, type IconName } from './src/ui';
import { listAttempts, listExams, type Exam } from './src/db';
import { PROVIDERS, getApiKey, getModel, getProvider, setApiKey, setModel, setProvider, type Provider } from './src/ai';
import Keys from './src/screens/Keys';
import Scan from './src/screens/Scan';
import Result from './src/screens/Result';

type Route = { name: 'home' | 'scan' | 'results' | 'keys' | 'settings' } | { name: 'result'; exam: Exam; attemptId: number };

const tabs: [Extract<Route, { name: string }>['name'], string, IconName][] = [
  ['home', 'Dashboard', 'view-dashboard-outline'], ['results', 'Results', 'clipboard-check-outline'],
  ['keys', 'Answer Keys', 'key-outline'], ['settings', 'Settings', 'cog-outline'],
];

function Settings() {
  const [provider, setP] = useState<Provider>(getProvider);
  const [key, setKey] = useState(() => getApiKey());
  const [model, setM] = useState(() => getModel());
  const pick = (p: Provider) => { setProvider(p); setP(p); setKey(getApiKey(p)); setM(getModel(p)); };
  const info = PROVIDERS[provider];
  return (
    <>
      <Title>Settings</Title>
      <Card>
        <T bold>AI provider</T>
        <View style={{ gap: 8 }}>
          {(Object.keys(PROVIDERS) as Provider[]).map(p => (
            <Pressable key={p} onPress={() => pick(p)} accessibilityRole="radio" accessibilityState={{ selected: p === provider }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: p === provider ? c.purple : c.line }}>
              <Icon name={p === provider ? 'radiobox-marked' : 'radiobox-blank'} size={20} color={p === provider ? c.purple : c.dim} />
              <T>{PROVIDERS[p].label}</T>
            </Pressable>
          ))}
        </View>
        <Input placeholder="API key" autoCapitalize="none" autoCorrect={false} secureTextEntry value={key} onChangeText={v => { setKey(v); setApiKey(provider, v); }} />
        <Input placeholder="Model" autoCapitalize="none" autoCorrect={false} value={model} onChangeText={v => { setM(v); setModel(provider, v); }} />
        <T color={c.dim}>{info.hint} Saved on this phone only.</T>
      </Card>
    </>
  );
}

function Results({ open }: { open: (exam: Exam, attemptId: number) => void }) {
  const [subject, setSubject] = useState('');
  const [board, setBoard] = useState('');
  const all = listAttempts();
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  return (
    <>
      <Title>Results</Title>
      <Select label="Board" value={board} options={uniq(all.map(a => a.board))} allLabel="All boards" onChange={setBoard} />
      <Select label="Subject" value={subject} options={uniq(all.filter(a => !board || a.board === board).map(a => a.subject))} allLabel="All subjects" onChange={setSubject} />
      {!all.length && <T center color={c.dim}>No papers checked yet.</T>}
      {all.filter(a => (!board || a.board === board) && (!subject || a.subject === subject)).map(a => (
        <Card key={a.attemptId} style={{ padding: 0, overflow: 'hidden' }}>
          <View style={{ backgroundColor: c.head, padding: 14, gap: 6 }}>
            {!!a.board && <View style={{ alignSelf: 'flex-end', borderWidth: 1, borderColor: c.mint, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2 }}><T size={11} color={c.mint}>{a.board}</T></View>}
            <T bold size={15}>{a.title}</T>
          </View>
          <View style={{ padding: 14, gap: 4 }}>
            <T color={c.dim}>Date & Time</T>
            <T bold>{new Date(a.takenAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</T>
            {!!a.school && <><T color={c.dim}>School</T><T bold>{a.school}</T></>}
            <T bold center color={c.blue} style={{ marginVertical: 8 }}>{`Total Marks: ${a.correct}/${a.total}`}</T>
            <Button title="View Result" onPress={() => open(a, a.attemptId)} />
          </View>
        </Card>
      ))}
    </>
  );
}

export default function App() {
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const route = stack[stack.length - 1];
  const go = (r: Route) => setStack(s => [...s, r]);
  const tab = (r: Route) => setStack(r.name === 'home' ? [r] : [{ name: 'home' }, r]);
  const openResult = (exam: Exam, attemptId: number) => go({ name: 'result', exam, attemptId });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length < 2) return false;
      setStack(s => s.slice(0, -1));
      return true;
    });
    return () => sub.remove();
  }, [stack.length]);

  const tiles: [string, IconName, string, Route][] = [
    ['Scan Answer Paper', 'line-scan', c.purple, { name: 'scan' }], ['Results', 'clipboard-check-outline', c.yellow, { name: 'results' }],
    ['Upload Answers', 'file-upload-outline', c.mint, { name: 'keys' }], ['Settings', 'cog-outline', c.blue, { name: 'settings' }],
  ];
  const exams = route.name === 'home' ? listExams().length : 0;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style="light" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14, borderBottomWidth: 1, borderColor: c.line }}>
          <Logo size={32} />
          <T bold size={18} style={{ flex: 1 }}>MCQ Grader</T>
          <Pressable accessibilityLabel="Home" onPress={() => tab({ name: 'home' })} style={{ backgroundColor: '#f1ebf8', borderRadius: 18, padding: 6 }}>
            <Icon name="home-outline" size={20} color={c.purpleDeep} />
          </Pressable>
        </View>
        <ScrollView key={stack.length + route.name} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
          {route.name === 'home' && (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
                {tiles.map(([label, icon, color, r]) => (
                  <Pressable key={label} onPress={() => go(r)} style={{ width: '48.5%' }}>
                    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 72, padding: 10 }}>
                      <View style={{ backgroundColor: color + '22', borderRadius: 8, padding: 8 }}><Icon name={icon} size={24} color={color} /></View>
                      <T bold size={13} style={{ flex: 1 }}>{label}</T>
                    </Card>
                  </Pressable>
                ))}
              </View>
              {!exams && <T center color={c.dim}>Start by adding a free Gemini key in Settings, then upload your answers.</T>}
            </>
          )}
          {route.name === 'scan' && <Scan addKeys={() => tab({ name: 'keys' })} done={(exam, attemptId) => setStack([{ name: 'home' }, { name: 'result', exam, attemptId }])} />}
          {route.name === 'result' && <Result exam={route.exam} attemptId={route.attemptId} scanAgain={() => tab({ name: 'scan' })} />}
          {route.name === 'results' && <Results open={openResult} />}
          {route.name === 'keys' && <Keys />}
          {route.name === 'settings' && <Settings />}
        </ScrollView>
        <View style={{ flexDirection: 'row', backgroundColor: c.bar, paddingVertical: 8 }}>
          {tabs.map(([name, label, icon]) => {
            const on = route.name === name;
            return (
              <Pressable key={name} onPress={() => tab({ name } as Route)} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                <View style={{ backgroundColor: on ? c.purple : 'transparent', borderRadius: 8, padding: 4 }}><Icon name={icon} color={on ? '#fff' : c.purple} /></View>
                <T size={11}>{label}</T>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
