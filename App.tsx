import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Linking, ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, FadeIn, Icon, Logo, Press, Pulse, T, c, stagger, type IconName } from './src/ui';
import { listAttempts, listExams, type Exam } from './src/db';
import { getApiKey } from './src/ai';
import UpdateCard from './src/UpdateCard';
import Splash from './src/Splash';
import Keys from './src/screens/Keys';
import AddKeys from './src/screens/AddKeys';
import Scan from './src/screens/Scan';
import Result from './src/screens/Result';
import Results from './src/screens/Results';
import Settings from './src/screens/Settings';

type Tab = 'home' | 'scan' | 'results' | 'keys' | 'settings';
type Route = { name: Tab | 'addkeys' } | { name: 'result'; exam: Exam; attemptId: number };

const tabs: [Tab, string, IconName, IconName][] = [
  ['home', 'Home', 'home-variant-outline', 'home-variant'], ['scan', 'Scan', 'camera-outline', 'camera'], ['results', 'Results', 'clipboard-check-outline', 'clipboard-check'],
  ['keys', 'Keys', 'key-outline', 'key'], ['settings', 'Settings', 'cog-outline', 'cog'],
];

// A tab icon: the purple pill grows out of the middle and the icon pops when the tab is chosen.
function TabItem({ label, icon, iconOn, on, onPress }: { label: string; icon: IconName; iconOn: IconName; on: boolean; onPress: () => void }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 9 }).start(); }, [on]);
  return (
    <Press onPress={onPress} label={label} pressed={0.9} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <View style={{ width: 60, height: 32, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', width: 60, height: 32, borderRadius: 16, backgroundColor: c.purple, opacity: v, transform: [{ scaleX: v }] }} />
        <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>
          <Icon name={on ? iconOn : icon} size={24} color={on ? '#fff' : c.dim} />
        </Animated.View>
      </View>
      <T size={11} color={on ? c.text : c.dim} bold={on}>{label}</T>
    </Press>
  );
}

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

function Home({ go, ready }: { go: (r: Route) => void; ready: boolean }) {
  const exams = listExams().length;
  const recent = listAttempts().slice(0, 3);
  const hasKey = !!getApiKey();
  return (
    <>
      <UpdateCard ready={ready} />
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
      <Press onPress={() => go({ name: exams ? 'scan' : 'addkeys' })} label={exams ? 'Scan your paper' : 'Add answers'} pressed={0.97}>
        <Card style={{ alignItems: 'center', paddingVertical: 44, backgroundColor: c.purpleSoft, borderWidth: 1, borderColor: c.purpleDeep }}>
          <Pulse><Icon name={exams ? 'camera-outline' : 'key-plus'} size={60} color={c.purple} /></Pulse>
          <T bold size={17}>{exams ? 'Scan your paper' : 'Add answers to start'}</T>
        </Card>
      </Press>
      {recent.length > 0 && <T bold color={c.dim}>Recent</T>}
      {recent.map((a, i) => (
        <FadeIn key={a.attemptId} delay={150 + stagger(i)}>
          <Press onPress={() => go({ name: 'result', exam: a, attemptId: a.attemptId })} pressed={0.98}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}><T bold>{a.title}</T><T size={12} color={c.dim}>{new Date(a.takenAt).toLocaleDateString('en-GB')}</T></View>
              <T bold size={20} color={c.green}>{`${a.correct}/${a.total}`}</T>
            </Card>
          </Press>
        </FadeIn>
      ))}
    </>
  );
}

export default function App() {
  const [splash, setSplash] = useState(true);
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
            <Press label="Back" onPress={back} hitSlop={10}><Icon name="arrow-left" size={24} /></Press>
          )}
          <Logo size={30} />
          <T bold size={18}>MCQ Grader</T>
        </View>
        <ScrollView key={stack.length + route.name} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
          <FadeIn y={10}><Guard>
            {route.name === 'home' && <Home go={go} ready={!splash} />}
            {route.name === 'scan' && <Scan addKeys={() => go({ name: 'addkeys' })} done={(exam, attemptId) => setStack([{ name: 'home' }, { name: 'result', exam, attemptId }])} />}
            {route.name === 'result' && <Result exam={route.exam} attemptId={route.attemptId} scanAgain={() => tab('scan')} />}
            {route.name === 'results' && <Results open={(exam, attemptId) => go({ name: 'result', exam, attemptId })} />}
            {route.name === 'keys' && <Keys add={() => go({ name: 'addkeys' })} />}
            {route.name === 'addkeys' && <AddKeys done={() => setStack([{ name: 'home' }, { name: 'keys' }])} />}
            {route.name === 'settings' && <Settings />}
          </Guard></FadeIn>
        </ScrollView>
        <View style={{ flexDirection: 'row', backgroundColor: c.bar, paddingVertical: 8 }}>
          {tabs.map(([name, label, icon, iconOn]) => <TabItem key={name} label={label} icon={icon} iconOn={iconOn} on={active === name} onPress={() => tab(name)} />)}
        </View>
        {splash && <Splash onDone={() => setSplash(false)} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
