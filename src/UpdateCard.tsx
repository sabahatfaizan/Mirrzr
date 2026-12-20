import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, FadeIn, Icon, T, c } from './ui';
import { checkUpdate, installUpdate, type Update } from './update';

/** Checks for a newer build when it appears and offers a one-tap update. Shows nothing when up to date. */
export default function UpdateCard() {
  const [up, setUp] = useState<Update | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { checkUpdate().then(setUp).catch(() => {}); }, []);
  if (!up) return null;
  const go = async () => {
    setBusy(true);
    try { await installUpdate(up); }
    catch (e) { Alert.alert('Update failed', (e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <FadeIn>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: c.purple }}>
        <Icon name="cloud-download-outline" size={28} color={c.purple} />
        <View style={{ flex: 1 }}><T bold>Update ready</T><T size={12} color={c.dim}>{`Build ${up.build} · ${up.mb} MB`}</T></View>
        <Button icon="download" title={busy ? 'Getting…' : 'Update'} busy={busy} disabled={busy} onPress={go} />
      </Card>
    </FadeIn>
  );
}
