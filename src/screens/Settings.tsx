import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { Button, Card, FadeIn, Icon, Input, Press, T, Title, c } from '../ui';
import { PROVIDERS, getApiKey, getModel, getProvider, setApiKey, setModel, setProvider, testAi, type Provider } from '../ai';
import { getLevel, getLibrary, isCreator, refreshLibrary, setCreator, setLevel } from '../libraryStore';
import { LEVELS, type Level } from '../library.ts';
import UpdateSheet from '../UpdateSheet';
import { checkUpdate, currentBuild, type Update } from '../update';
import { SERVER } from '../config';

export default function Settings() {
  const [provider, setP] = useState<Provider>(getProvider);
  const [key, setKey] = useState(() => getApiKey());
  const [model, setM] = useState(() => getModel());
  const [more, setMore] = useState(false);
  const [testing, setTesting] = useState(false);
  const [level, setL] = useState<Level | ''>(getLevel);
  const [creator, setCreatorOn] = useState(isCreator);
  const [syncing, setSyncing] = useState(false);
  const library = getLibrary();
  const sync = async () => {
    setSyncing(true);
    try {
      const r = await refreshLibrary();
      Alert.alert('Library updated', `${r.papers} papers.${r.skipped ? `\n${r.skipped} paper(s) in the file have mistakes and were skipped.` : ''}`);
    } catch (e) { Alert.alert('Could not update the library', (e as Error).message); }
    finally { setSyncing(false); }
  };
  const pick = (p: Provider) => { setProvider(p); setP(p); setKey(getApiKey(p)); setM(getModel(p)); };

  const test = async () => {
    setTesting(true);
    try { await testAi(); Alert.alert('Working', 'The AI answered. You are ready to scan.'); }
    catch (e) { Alert.alert('Not working', (e as Error).message); }
    finally { setTesting(false); }
  };
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState<Update | null>(null);
  const [showUpdate, setShowUpdate] = useState(false);
  const update = async () => {
    setChecking(true);
    try {
      const u = await checkUpdate();
      if (!u) Alert.alert('Up to date', `Build ${currentBuild()}`);
      else { setFound(u); setShowUpdate(true); }
    } catch (e) { Alert.alert('Could not check', (e as Error).message); }
    finally { setChecking(false); }
  };


  return (
    <>
      <Title>Settings</Title>
      <FadeIn><Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="school-outline" color={c.lime} /><T bold>My level</T></View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {LEVELS.map(l => (
            <Press key={l} onPress={() => { setLevel(l); setL(l); }} role="radio" state={{ selected: l === level }} label={l} pressed={0.97}
              style={{ flex: 1, alignItems: 'center', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: l === level ? c.lime : c.line, backgroundColor: l === level ? c.limeSoft : 'transparent' }}>
              <T bold color={l === level ? c.lime : c.text}>{l}</T>
            </Press>
          ))}
        </View>
      </Card></FadeIn>
      <FadeIn delay={60}><Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="book-open-page-variant-outline" color={c.lime} /><T bold>Paper library</T></View>
        <T color={c.dim} size={12}>{`${library.papers.length} papers${library.updated ? ` · updated ${library.updated}` : ''}. New papers arrive by themselves when the app opens.`}</T>
        <Button ghost icon="cloud-download-outline" title="Update now" busy={syncing} disabled={syncing} onPress={sync} />
      </Card></FadeIn>
      {creator && !SERVER.trim() && <FadeIn><Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="creation" color={c.lime} /><T bold>Owner AI setup</T></View>
        <Input placeholder="Paste your key here" autoCapitalize="none" autoCorrect={false} secureTextEntry value={key} onChangeText={v => { setKey(v); setApiKey(provider, v); }} />
        <Button ghost icon="open-in-new" title={PROVIDERS[provider].free ? 'Get a free key' : 'Get a key'} onPress={() => Linking.openURL(PROVIDERS[provider].keyUrl)} />
        <Button icon="check-circle-outline" title={testing ? 'Testing…' : 'Test'} busy={testing} disabled={!key.trim() || testing} onPress={test} />
        <Press onPress={() => setMore(m => !m)} label="More" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
          <Icon name={more ? 'chevron-up' : 'chevron-down'} size={20} color={c.dim} />
          <T color={c.dim}>Change AI provider or model</T>
        </Press>
        {more && (
          <FadeIn y={8}>
            {(Object.keys(PROVIDERS) as Provider[]).map(p => (
              <Press key={p} onPress={() => pick(p)} role="radio" state={{ selected: p === provider }} pressed={0.98}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: p === provider ? c.lime : c.line }}>
                <Icon name={p === provider ? 'radiobox-marked' : 'radiobox-blank'} size={20} color={p === provider ? c.lime : c.dim} />
                <T>{PROVIDERS[p].label}</T>
              </Press>
            ))}
            <Input placeholder="Model" autoCapitalize="none" autoCorrect={false} value={model} onChangeText={v => { setM(v); setModel(provider, v); }} />
            <T size={12} color={c.dim}>{PROVIDERS[provider].hint}</T>
          </FadeIn>
        )}
      </Card></FadeIn>}
      <FadeIn delay={200}><Press onPress={() => { setCreator(!creator); setCreatorOn(!creator); }} role="checkbox" state={{ checked: creator }} label="Creator tools" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
        <Icon name={creator ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={creator ? c.lime : c.dim} />
        <View style={{ flex: 1 }}>
          <T>Creator tools</T>
          <T color={c.dim} size={12}>For the owner and trusted helpers: upload, review and share answer-key PDFs or photos.</T>
        </View>
      </Press></FadeIn>
      <FadeIn delay={240}><Button ghost icon="cloud-download-outline" title="Check for app updates" busy={checking} disabled={checking} onPress={update} /></FadeIn>
      {found && <UpdateSheet update={found} visible={showUpdate} onClose={() => setShowUpdate(false)} />}
    </>
  );
}
