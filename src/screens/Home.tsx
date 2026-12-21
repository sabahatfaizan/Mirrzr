import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, FadeIn, Icon, Logo, Press, T, c, type IconName } from '../ui';
import { listAttempts, type Exam } from '../db';
import { getLevel, isCreator } from '../libraryStore';
import UpdateCard from '../UpdateCard';
import UpdateSheet from '../UpdateSheet';
import { checkUpdate, currentBuild, type Update } from '../update';

type Go = (r: { name: 'scan' | 'results' | 'keys' | 'settings' | 'mykeys' } | { name: 'addkeys'; start?: 'scan' | 'paste' | 'file' } | { name: 'result'; exam: Exam; attemptId: number }) => void;

function Tile({ icon, title, detail, onPress, tint = c.aqua, delay = 0 }: { icon: IconName; title: string; detail: string; onPress: () => void; tint?: string; delay?: number }) {
  return (
    <FadeIn delay={delay} y={10} style={{ width: '48.5%' }}>
      <Press onPress={onPress} label={title} pressed={0.96} style={{ minHeight: 116, padding: 14, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, justifyContent: 'space-between', elevation: 4 }}>
        <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: tint + '24', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={24} color={tint} />
        </View>
        <View style={{ gap: 3 }}>
          <T bold size={15}>{title}</T>
          <T color={c.dim} size={11}>{detail}</T>
        </View>
      </Press>
    </FadeIn>
  );
}

export default function Home({ go, ready }: { go: Go; ready: boolean }) {
  const [found, setFound] = useState<Update | null>(null);
  const [showUpdate, setShowUpdate] = useState(false);
  const creator = isCreator();
  const level = getLevel();
  const latest = listAttempts()[0];
  const updates = async () => {
    try {
      const u = await checkUpdate();
      if (!u) Alert.alert('Up to date', `Build ${currentBuild()}`);
      else { setFound(u); setShowUpdate(true); }
    } catch (e) { Alert.alert('Could not check', (e as Error).message); }
  };

  return (
    <>
      <UpdateCard ready={ready} />
      <FadeIn>
        <Card style={{ padding: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Logo size={48} />
            <View style={{ flex: 1, gap: 3 }}>
              <T size={12} color={c.dim}>YOUR EXAM WORKSPACE</T>
              <T bold size={21}>Ready when you are.</T>
            </View>
            <View style={{ backgroundColor: c.limeSoft, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 }}>
              <T bold size={12} color={c.lime}>{level || 'SSC'}</T>
            </View>
          </View>
          <T color={c.dim} size={12}>Scan your marked answer sheet, review every answer and get your score.</T>
        </Card>
      </FadeIn>
      <FadeIn delay={80}>
        <Press onPress={() => go({ name: 'scan' })} pressed={0.98} style={{ backgroundColor: c.lime, borderRadius: 22, padding: 20, minHeight: 112, flexDirection: 'row', alignItems: 'center', gap: 16, elevation: 6 }}>
          <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: '#0B1020', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="camera-outline" size={29} color={c.lime} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T bold size={20} color="#0B1020">Scan a paper</T>
            <T size={12} color="#26330D">Read ticks · review · calculate</T>
          </View>
          <Icon name="arrow-up-right" color="#0B1020" size={25} />
        </Press>
      </FadeIn>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        <Tile icon="clipboard-check-outline" title="Results" detail={latest ? `Latest: ${latest.correct}/${latest.total}` : 'Your past scores'} onPress={() => go({ name: 'results' })} tint={c.aqua} delay={130} />
        <Tile icon="file-document-outline" title="Papers" detail="Find an answer key" onPress={() => go({ name: 'keys' })} tint={c.orange} delay={180} />
        <Tile icon="cog-outline" title="Settings" detail="Level and app updates" onPress={() => go({ name: 'settings' })} tint={c.lime} delay={230} />
        {creator && <Tile icon="key-outline" title="Creator tools" detail="Manage shared papers" onPress={() => go({ name: 'mykeys' })} tint={c.coral} delay={280} />}
      </View>
      <FadeIn delay={300}>
        <Button ghost icon="cloud-download-outline" title={`Check for updates · Build ${currentBuild()}`} onPress={updates} />
      </FadeIn>
      {found && <UpdateSheet update={found} visible={showUpdate} onClose={() => setShowUpdate(false)} />}
    </>
  );
}
