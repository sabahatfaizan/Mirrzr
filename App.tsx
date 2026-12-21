import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button, FadeIn, Icon, Logo, Press, T, c, type IconName } from './src/ui';
import { type Exam } from './src/db';
import Home from './src/screens/Home';
import Keys from './src/screens/Keys';
import Papers from './src/screens/Papers';
import Level from './src/screens/Level';
import { getLevel, refreshLibrary, setLevel } from './src/libraryStore';
import type { Level as LevelId, Paper } from './src/library.ts';
import AddKeys from './src/screens/AddKeys';
import Scan from './src/screens/Scan';
import Result from './src/screens/Result';
import Results from './src/screens/Results';
import Settings from './src/screens/Settings';

type Tab = 'home' | 'scan' | 'results' | 'keys' | 'settings';
type Route = { name: Tab | 'addkeys' | 'mykeys'; start?: 'scan' | 'paste' | 'file'; paper?: Paper } | { name: 'result'; exam: Exam; attemptId: number };

const tabs: [Tab, string, IconName, IconName][] = [
  ['home', 'Home', 'home-variant-outline', 'home-variant'], ['scan', 'Scan', 'camera-outline', 'camera'], ['results', 'Results', 'clipboard-check-outline', 'clipboard-check'],
  ['keys', 'Papers', 'file-document-outline', 'file-document'], ['settings', 'Settings', 'cog-outline', 'cog'],
];

// A tab icon: the purple pill grows out of the middle and the icon pops when the tab is chosen.
function TabItem({ label, icon, iconOn, on, onPress }: { label: string; icon: IconName; iconOn: IconName; on: boolean; onPress: () => void }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 9 }).start(); }, [on]);
  return (
    <Press onPress={onPress} label={label} pressed={0.9} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <View style={{ width: 60, height: 32, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>
          <Icon name={on ? iconOn : icon} size={24} color={on ? '#0B1020' : c.dim} />
        </Animated.View>
      </View>
      <T size={11} color={on ? c.text : c.dim} bold={on}>{label}</T>
    </Press>
  );
}

function TabBar({ active, onPress }: { active: Tab; onPress: (name: Tab) => void }) {
  const [width, setWidth] = useState(0);
  const slide = useRef(new Animated.Value(0)).current;
  const index = Math.max(0, tabs.findIndex(([name]) => name === active));
  useEffect(() => {
    if (!width) return;
    const segment = width / tabs.length;
    Animated.spring(slide, { toValue: index * segment + (segment - 60) / 2, useNativeDriver: true, speed: 17, bounciness: 7 }).start();
  }, [index, width]);
  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ position: 'relative', flexDirection: 'row', backgroundColor: c.bar, paddingVertical: 8 }}>
      {width > 0 && <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 8, left: 0, width: 60, height: 32, borderRadius: 16, backgroundColor: c.lime, transform: [{ translateX: slide }] }} />}
      {tabs.map(([name, label, icon, iconOn]) => <TabItem key={name} label={label} icon={icon} iconOn={iconOn} on={active === name} onPress={() => onPress(name)} />)}
    </View>
  );
}

// A round lilac button in the header, like the shortcuts at the top of Udvash.
function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} label={label} pressed={0.88} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={21} color={'#0B1020'} />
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

export default function App() {
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const [level, setLevelState] = useState<LevelId | ''>(getLevel);
  const route = stack[stack.length - 1];
  const go = (r: Route) => setStack(s => [...s, r]);
  const back = () => setStack(s => (s.length > 1 ? s.slice(0, -1) : s));
  const tab = (name: Tab) => setStack(name === 'home' ? [{ name }] : [{ name: 'home' }, { name }]);
  const active: Tab = route.name === 'addkeys' || route.name === 'mykeys' ? 'settings' : route.name === 'result' ? 'results' : route.name;

  // Fetch the newest paper library in the background. If there is no internet the saved copy is used.
  useEffect(() => { refreshLibrary().catch(() => {}); }, []);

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
          <T bold size={18} style={{ flex: 1 }}>MCQ Grader</T>
          {route.name !== 'home' && <RoundButton icon="home-variant-outline" label="Home" onPress={() => tab('home')} />}
          <RoundButton icon="history" label="Results" onPress={() => tab('results')} />
          <RoundButton icon="cog-outline" label="Settings" onPress={() => tab('settings')} />
        </View>
        <ScrollView key={level ? stack.length + route.name : 'level'} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
          {!level ? <Level onPick={l => { setLevel(l); setLevelState(l); }} /> : <FadeIn y={10}><Guard>
            {route.name === 'home' && <Home go={go} ready={true} />}
            {route.name === 'scan' && <Scan paper={route.paper} done={(exam, attemptId) => setStack([{ name: 'home' }, { name: 'result', exam, attemptId }])} />}
            {route.name === 'result' && <Result exam={route.exam} attemptId={route.attemptId} scanAgain={() => tab('scan')} />}
            {route.name === 'results' && <Results open={(exam, attemptId) => go({ name: 'result', exam, attemptId })} />}
            {route.name === 'keys' && <Papers pick={paper => go({ name: 'scan', paper })} />}
            {route.name === 'mykeys' && <Keys add={() => go({ name: 'addkeys' })} />}
            {route.name === 'addkeys' && <AddKeys start={route.start} done={() => setStack([{ name: 'home' }, { name: 'mykeys' }])} />}
            {route.name === 'settings' && <Settings />}
          </Guard></FadeIn>}
        </ScrollView>
        {!!level && (
          <TabBar active={active} onPress={tab} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
