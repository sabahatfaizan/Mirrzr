import { useRef, useState, useEffect } from 'react';
import { Alert, Animated, Linking, View } from 'react-native';
import { Button, Card, FadeIn, Icon, Press, T, c, stagger, type IconName } from '../ui';
import { listAttempts, type Exam } from '../db';
import { getLevel, isCreator } from '../libraryStore';
import { PROVIDERS, getApiKey, getProvider, testAi } from '../ai';
import UpdateCard from '../UpdateCard';
import UpdateSheet from '../UpdateSheet';
import { checkUpdate, currentBuild, type Update } from '../update';

type Go = (r: { name: 'scan' | 'results' | 'keys' | 'settings' | 'mykeys' } | { name: 'addkeys'; start?: 'scan' | 'paste' | 'file' } | { name: 'result'; exam: Exam; attemptId: number }) => void;
type TileSpec = { label: string; icon: IconName; color: string; onPress: () => void; sub?: string };

type Seg = { id: 'grade' | 'creator' | 'more'; label: string; icon: IconName; color: string };
const GRADE: Seg = { id: 'grade', label: 'Grade', icon: 'check-decagram', color: '#ffffff' };
const CREATOR: Seg = { id: 'creator', label: 'Creator', icon: 'key-variant', color: c.mint };
const MORE: Seg = { id: 'more', label: 'More', icon: 'tune-variant', color: c.orange };

// The strip under the header: a purple pill slides under the chosen word, with a small pointer into the tiles below.
function Strip({ segments, value, onChange }: { segments: Seg[]; value: number; onChange: (i: number) => void }) {
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(value)).current;
  useEffect(() => { Animated.spring(x, { toValue: value, useNativeDriver: true, speed: 14, bounciness: 8 }).start(); }, [value]);
  const seg = (w - 8) / segments.length;
  return (
    <View style={{ marginBottom: 8 }} onLayout={e => setW(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: c.purpleSoft, borderWidth: 1, borderColor: c.purpleDeep }}>
        {w > 0 && (
          <Animated.View style={{ position: 'absolute', left: 4, top: 4, bottom: 4, width: seg, transform: [{ translateX: x.interpolate({ inputRange: [0, 1, 2], outputRange: [0, seg, seg * 2], extrapolate: 'clamp' }) }] }}>
            <View style={{ flex: 1, borderRadius: 12, backgroundColor: '#6d44a3' }} />
            <View style={{ position: 'absolute', alignSelf: 'center', bottom: -13, width: 14, height: 14, backgroundColor: '#6d44a3', transform: [{ rotate: '45deg' }], borderRadius: 2 }} />
          </Animated.View>
        )}
        {segments.map((s, i) => (
          <Press key={s.id} onPress={() => onChange(i)} label={s.label} pressed={0.97} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 }}>
            <Icon name={s.icon} size={20} color={s.color} />
            <T bold={value === i} color={value === i ? '#fff' : c.dim}>{s.label}</T>
          </Press>
        ))}
      </View>
    </View>
  );
}

// One tile: a tinted square holding a coloured icon, and the name beside it.
function Tile({ label, icon, color, onPress, sub, delay }: TileSpec & { delay: number }) {
  return (
    <FadeIn delay={delay} y={12} style={{ width: '48.5%' }}>
      <Press onPress={onPress} label={label} pressed={0.95} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, padding: 11, borderRadius: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
        <View style={{ width: 44, height: 44, borderRadius: 11, backgroundColor: color + '26', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={25} color={color} /></View>
        <View style={{ flex: 1 }}>
          <T size={15}>{label}</T>
          {sub ? <T size={11} color={c.dim}>{sub}</T> : null}
        </View>
      </Press>
    </FadeIn>
  );
}

export default function Home({ go, ready }: { go: Go; ready: boolean }) {
  const [seg, setSeg] = useState(0);
  const [testing, setTesting] = useState(false);
  const [found, setFound] = useState<Update | null>(null);
  const [showUpdate, setShowUpdate] = useState(false);
  const creator = isCreator();
  const level = getLevel();
  const latest = listAttempts()[0];
  const hasKey = !!getApiKey();

  const test = async () => {
    setTesting(true);
    try { await testAi(); Alert.alert('The AI works', 'Your key is good.'); }
    catch (e) { Alert.alert('The AI did not answer', (e as Error).message); }
    finally { setTesting(false); }
  };
  const updates = async () => {
    try {
      const u = await checkUpdate();
      if (!u) Alert.alert('Up to date', `Build ${currentBuild()}`);
      else { setFound(u); setShowUpdate(true); }
    } catch (e) { Alert.alert('Could not check', (e as Error).message); }
  };

  const segments = creator ? [GRADE, CREATOR, MORE] : [GRADE, MORE];
  const grade: TileSpec[] = [
    { label: 'Scan Paper', icon: 'camera-outline', color: c.orange, onPress: () => go({ name: 'scan' }) },
    { label: 'Results', icon: 'clipboard-check-outline', color: c.mint, onPress: () => go({ name: 'results' }) },
    { label: 'Latest Result', icon: 'history', color: c.yellow, sub: latest ? `${latest.correct}/${latest.total}` : undefined, onPress: () => go(latest ? { name: 'result', exam: latest, attemptId: latest.attemptId } : { name: 'results' }) },
    { label: 'Papers', icon: 'file-document-outline', color: c.purple, sub: level, onPress: () => go({ name: 'keys' }) },
  ];
  const creatorTiles: TileSpec[] = [
    { label: 'Scan Answers', icon: 'camera-plus-outline', color: c.red, onPress: () => go({ name: 'addkeys', start: 'scan' }) },
    { label: 'Paste Answers', icon: 'clipboard-text-outline', color: c.cyan, onPress: () => go({ name: 'addkeys', start: 'paste' }) },
    { label: 'Import File', icon: 'file-upload-outline', color: c.blue, onPress: () => go({ name: 'addkeys', start: 'file' }) },
    { label: 'My Keys', icon: 'key-outline', color: c.purple, onPress: () => go({ name: 'mykeys' }) },
    { label: 'Back up', icon: 'cloud-upload-outline', color: c.mint, onPress: () => go({ name: 'settings' }) },
    { label: 'Restore', icon: 'backup-restore', color: c.orange, onPress: () => go({ name: 'settings' }) },
  ];
  const more: TileSpec[] = [
    { label: 'AI Key', icon: 'creation', color: c.purple, onPress: () => go({ name: 'settings' }) },
    { label: testing ? 'Testing…' : 'Test AI', icon: 'flash-outline', color: c.yellow, onPress: test },
    { label: 'Updates', icon: 'cloud-download-outline', color: c.cyan, sub: `Build ${currentBuild()}`, onPress: updates },
    { label: 'Settings', icon: 'cog-outline', color: c.blue, onPress: () => go({ name: 'settings' }) },
  ];
  const tiles = creator ? [grade, creatorTiles, more] : [grade, more];

  return (
    <>
      <UpdateCard ready={ready} />
      {!hasKey && (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="creation" color={c.purple} /><T bold>Set up the AI (free)</T></View>
          <T color={c.dim}>Get a free key, then paste it in Settings.</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button ghost icon="open-in-new" title="Get key" onPress={() => Linking.openURL(PROVIDERS[getProvider()].keyUrl)} /></View>
            <View style={{ flex: 1 }}><Button icon="cog-outline" title="Settings" onPress={() => go({ name: 'settings' })} /></View>
          </View>
        </Card>
      )}
      <Strip segments={segments} value={seg} onChange={setSeg} />
      <View key={seg} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {tiles[Math.min(seg, tiles.length - 1)].map((t, i) => <Tile key={t.label} {...t} delay={stagger(i) * 0.8} />)}
      </View>
      {found && <UpdateSheet update={found} visible={showUpdate} onClose={() => setShowUpdate(false)} />}
    </>
  );
}
