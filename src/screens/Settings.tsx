import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Button, Card, Icon, Input, T, Title, c } from '../ui';
import { PROVIDERS, getApiKey, getModel, getProvider, setApiKey, setModel, setProvider, testAi, type Provider } from '../ai';
import { exportLibrary, saveSets } from '../db';
import { toSets } from '../extract.ts';

export default function Settings() {
  const [provider, setP] = useState<Provider>(getProvider);
  const [key, setKey] = useState(() => getApiKey());
  const [model, setM] = useState(() => getModel());
  const [more, setMore] = useState(false);
  const [testing, setTesting] = useState(false);
  const pick = (p: Provider) => { setProvider(p); setP(p); setKey(getApiKey(p)); setM(getModel(p)); };

  const test = async () => {
    setTesting(true);
    try { await testAi(); Alert.alert('Working', 'The AI answered. You are ready to scan.'); }
    catch (e) { Alert.alert('Not working', (e as Error).message); }
    finally { setTesting(false); }
  };
  const backup = async () => {
    try {
      const f = new File(Paths.cache, 'mcq-grader-library.json');
      if (!f.exists) f.create();
      f.write(JSON.stringify(exportLibrary(), null, 1));
      await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: 'Save your answer library' });
    } catch (e) { Alert.alert('Backup failed', (e as Error).message); }
  };
  const restore = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/*'] });
      if (res.canceled) return;
      const sets = toSets(JSON.parse(await new File(res.assets[0].uri).text())).filter(s => !s.missing.length);
      if (!sets.length) return Alert.alert('Nothing to restore', 'That file has no complete answer keys.');
      const r = saveSets(sets);
      Alert.alert('Restored', `${r.added} new, ${r.updated} updated.`);
    } catch { Alert.alert('Restore failed', 'That is not a file made by this app.'); }
  };

  return (
    <>
      <Title>Settings</Title>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="creation" color={c.purple} /><T bold>AI</T></View>
        <Input placeholder="Paste your key here" autoCapitalize="none" autoCorrect={false} secureTextEntry value={key} onChangeText={v => { setKey(v); setApiKey(provider, v); }} />
        {provider === 'gemini' && <Button ghost icon="open-in-new" title="Get a free key" onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} />}
        <Button icon="check-circle-outline" title={testing ? 'Testing…' : 'Test'} busy={testing} disabled={!key.trim() || testing} onPress={test} />
        <Pressable onPress={() => setMore(m => !m)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
          <Icon name={more ? 'chevron-up' : 'chevron-down'} size={20} color={c.dim} />
          <T color={c.dim}>Change AI provider or model</T>
        </Pressable>
        {more && (
          <>
            {(Object.keys(PROVIDERS) as Provider[]).map(p => (
              <Pressable key={p} onPress={() => pick(p)} accessibilityRole="radio" accessibilityState={{ selected: p === provider }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: p === provider ? c.purple : c.line }}>
                <Icon name={p === provider ? 'radiobox-marked' : 'radiobox-blank'} size={20} color={p === provider ? c.purple : c.dim} />
                <T>{PROVIDERS[p].label}</T>
              </Pressable>
            ))}
            <Input placeholder="Model" autoCapitalize="none" autoCorrect={false} value={model} onChangeText={v => { setM(v); setModel(provider, v); }} />
            <T size={12} color={c.dim}>{PROVIDERS[provider].hint}</T>
          </>
        )}
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="database-outline" color={c.purple} /><T bold>Answer library</T></View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button ghost icon="export-variant" title="Back up" onPress={backup} /></View>
          <View style={{ flex: 1 }}><Button ghost icon="import" title="Restore" onPress={restore} /></View>
        </View>
      </Card>
    </>
  );
}
