import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Linking, ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, FadeIn, Icon, Logo, Press, Pulse, T, c, stagger, type IconName } from './src/ui';
import { listAttempts, listExams, type Exam } from './src/db';
import { getApiKey } from './src/ai';
import UpdateCard from './src/UpdateCard';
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

function Home({ go }: { go: (r: Route) => void }) {
  const exams = listExams().length;
  const recent = listAttempts().slice(0, 3);
  const hasKey = !!getApiKey();
  return (
    <>
      <UpdateCard />
      {!hasKey && (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="creation" color={c.purple} /><T bold>Set up the free AI</T></View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button ghost icon="open-in-new" title="Get key" onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} /></View>
            <View style={{ flex: 1 }}><Button icon="cog-outline" title="Settings" onPress={() => go({ name: 'settings' })} /></View>
          </View>
        </Card>
      )}
      <Press onPress={() => go({ name: exams ? 'scan' : 'addkeys' })} label={exams ? 'Scan your paper' : 'Add answers'} pressed={0.97}>
        <Card style={{ alignItems: 'center', paddingVertical: 48, backgroundColor: c.purpleSoft, borderWidth: 1, borderColor: c.purpleDeep }}>
          <Pulse><Icon name={exams ? 'camera-outline' : 'key-plus'} size={64} color={c.purple} /></Pulse>
        </Card>
      </Press>
      {recent.map((a, i) => (
        <FadeIn key={a.attemptId} delay={150 + stagger(i)}>
          <Press onPress={() => go({ name: 'result', exam: a, attemptId: a.attemptId })} pressed={0.98}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon name="clipboard-check-outline" color={c.dim} />
              <View style={{ flex: 1 }}><T bold>{a.title}</T><T size={12} color={c.dim}>{new Date(a.takenAt).toLocaleDateString('en-GB')}</T></View>
              <T bold size={20} color={c.green}>{`${a.correct}/${a.total}`}</T>
            </Card>
          </Press>
        </FadeIn>
      ))}
    </>
  );
}


function IntroSplash({ onDone }: { onDone: () => void }) {
  const sweep = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const sweepLoop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1900, easing: Easing.linear, useNativeDriver: true }));
    const orbitLoop = Animated.loop(Animated.timing(orbit, { toValue: 1, duration: 16000, easing: Easing.linear, useNativeDriver: true }));
    sweepLoop.start(); orbitLoop.start();
    const listener = progress.addListener(({ value }) => setPct(Math.round(value)));
    Animated.timing(progress, { toValue: 100, duration: 2300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    const timer = setTimeout(onDone, 2450);
    return () => { clearTimeout(timer); sweepLoop.stop(); orbitLoop.stop(); progress.removeListener(listener); };
  }, [onDone]);
  const spin = sweep.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const orbitSpin = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  return (
    <View style={{ flex: 1, backgroundColor: '#101114', alignItems: 'center', justifyContent: 'center' }}>
      <StatusBar style="light" />
      <View style={{ width: 240, height: 240, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: 216, height: 216, borderRadius: 108, borderWidth: 1, borderColor: '#31518a55' }} />
        <Animated.View style={{ position: 'absolute', width: 176, height: 176, borderRadius: 88, borderWidth: 2, borderColor: '#243b66', borderTopColor: 'transparent', borderRightColor: '#4b80ec', transform: [{ rotate: spin }] }} />
        <Animated.View style={{ position: 'absolute', width: 216, height: 216, transform: [{ rotate: orbitSpin }] }}>
          <View style={{ position: 'absolute', top: 10, left: 105, width: 6, height: 6, borderRadius: 3, backgroundColor: '#b6a1ff' }} />
          <View style={{ position: 'absolute', right: 8, top: 105, width: 5, height: 5, borderRadius: 3, backgroundColor: '#b6a1ff' }} />
          <View style={{ position: 'absolute', bottom: 8, left: 105, width: 6, height: 6, borderRadius: 3, backgroundColor: '#b6a1ff' }} />
        </Animated.View>
        <View style={{ position: 'absolute', width: 138, height: 138, borderRadius: 69, backgroundColor: '#4c76d522' }} />
        <Logo size={98} />
      </View>
      <View style={{ width: 260, marginTop: 28, alignItems: 'center', gap: 9 }}>
        <View style={{ width: '100%', height: 5, borderRadius: 5, backgroundColor: '#202b43', overflow: 'hidden' }}>
          <Animated.View style={{ height: 5, borderRadius: 5, backgroundColor: '#8b8df4', width: progress.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
        </View>
        <T size={12} color="#aeb3c2">{pct}%</T>
      </View>
      <T size={11} color="#646b7a" style={{ position: 'absolute', bottom: 26 }}>© Sabahat Faizan 2027</T>
    </View>
  );
}

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const finishIntro = useCallback(() => setShowIntro(false), []);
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

  if (showIntro) return <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: '#101114' }}><IntroSplash onDone={finishIntro} /></SafeAreaView></SafeAreaProvider>;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style="light" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }}>
          {stack.length > 1 && route.name !== 'scan' && (
            <Press label="Back" onPress={back} hitSlop={10}><Icon name="arrow-left" size={24} /></Press>
          )}
          <Logo size={30} />
        </View>
        <ScrollView key={stack.length + route.name} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
          <FadeIn y={10}><Guard>
            {route.name === 'home' && <Home go={go} />}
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
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
