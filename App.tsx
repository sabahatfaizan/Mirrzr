import { Component, useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Icon, Logo, T, c, type IconName } from './src/ui';
import { listAttempts, listExams, type Exam } from './src/db';
import { getApiKey } from './src/ai';
import Keys from './src/screens/Keys';
import AddKeys from './src/screens/AddKeys';
import Scan from './src/screens/Scan';
import Result from './src/screens/Result';
import Results from './src/screens/Results';
import Settings from './src/screens/Settings';

type Tab = 'home' | 'scan' | 'results' | 'keys' | 'settings';
type Route = { name: Tab | 'addkeys' } | { name: 'result'; exam: Exam; attemptId: number };

const tabs: [Tab, string, IconName][] = [
  ['home', 'Home', 'home-variant-outline'], ['scan', 'Scan', 'camera-outline'], ['results', 'Results', 'clipboard-check-outline'],
  ['keys', 'Keys', 'key-outline'], ['settings', 'Settings', 'cog-outline'],
];

// A screen that fails shows what went wrong instead of closing the app.
class Guard extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ padding: 20, gap: 12 }}>
        <Icon name="alert-circle-outline" size={36} color={c.orange} />
        <T bold>Something went wrong</T>
        <T color={c.dim}>{this.state.error.message}</T>
        <Button title="Try again" onPress={() => this.setState({ error: undefined })} />
      </View>
    );
  }
}

function Home({ go }: { go: (r: Route) => void }) {
  const exams = listExams().length;
  const recent = listAttempts().slice(0, 3);
  const hasKey = !!getApiKey();
  return (
    <>
      {!hasKey && (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="creation" color={c.purple} /><T bold>Set up the AI (free)</T></View>
          <T color={c.dim}>Get a free key, then paste it in Settings.</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button ghost icon="open-in-new" title="Get key" onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} /></View>
            <View style={{ flex: 1 }}><Button icon="cog-outline" title="Settings" onPress={() => go({ name: 'settings' })} /></View>
          </View>
        </Card>
      )}
      <Pressable onPress={() => go({ name: exams ? 'scan' : 'addkeys' })} accessibilityRole="button" accessibilityLabel="Scan your paper">
        <Card style={{ alignItems: 'center', paddingVertical: 44, backgroundColor: c.purpleSoft, borderWidth: 1, borderColor: c.purpleDeep }}>
          <Icon name={exams ? 'camera-outline' : 'key-plus'} size={60} color={c.purple} />
          <T bold size={17}>{exams ? 'Scan your paper' : 'Add answers to start'}</T>
        </Card>
      </Pressable>
      {recent.length > 0 && <T bold color={c.dim}>Recent</T>}
      {recent.map(a => (
        <Pressable key={a.attemptId} onPress={() => go({ name: 'result', exam: a, attemptId: a.attemptId })} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}><T bold>{a.title}</T><T size={12} color={c.dim}>{new Date(a.takenAt).toLocaleDateString('en-GB')}</T></View>
            <T bold size={20} color={c.green}>{`${a.correct}/${a.total}`}</T>
          </Card>
        </Pressable>
      ))}
    </>
  );
}

export default function App() {
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const route = stack[stack.length - 1];
  const go = (r: Route) => setStack(s => [...s, r]);
  const back = () => setStack(s => (s.length > 1 ? s.slice(0, -1) : s));
  const tab = (name: Tab) => setStack(name === 'home' ? [{ name }] : [{ name: 'home' }, { name }]);
  const active: Tab = route.name === 'addkeys' ? 'keys' : route.name === 'result' ? 'results' : route.name;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length < 2) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [stack.length]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style="light" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }}>
          {stack.length > 1 && route.name !== 'scan' && (
            <Pressable accessibilityLabel="Back" onPress={back} hitSlop={10}><Icon name="arrow-left" size={24} /></Pressable>
          )}
          <Logo size={30} />
          <T bold size={18}>MCQ Grader</T>
        </View>
        <ScrollView key={stack.length + route.name} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
          <Guard>
            {route.name === 'home' && <Home go={go} />}
            {route.name === 'scan' && <Scan addKeys={() => go({ name: 'addkeys' })} done={(exam, attemptId) => setStack([{ name: 'home' }, { name: 'result', exam, attemptId }])} />}
            {route.name === 'result' && <Result exam={route.exam} attemptId={route.attemptId} scanAgain={() => tab('scan')} />}
            {route.name === 'results' && <Results open={(exam, attemptId) => go({ name: 'result', exam, attemptId })} />}
            {route.name === 'keys' && <Keys add={() => go({ name: 'addkeys' })} />}
            {route.name === 'addkeys' && <AddKeys done={() => setStack([{ name: 'home' }, { name: 'keys' }])} />}
            {route.name === 'settings' && <Settings />}
          </Guard>
        </ScrollView>
        <View style={{ flexDirection: 'row', backgroundColor: c.bar, paddingVertical: 8 }}>
          {tabs.map(([name, label, icon]) => {
            const on = active === name;
            return (
              <Pressable key={name} onPress={() => tab(name)} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <View style={{ backgroundColor: on ? c.purple : 'transparent', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4 }}><Icon name={icon} color={on ? '#fff' : c.dim} /></View>
                <T size={11} color={on ? c.text : c.dim}>{label}</T>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
