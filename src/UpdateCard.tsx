import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Card, FadeIn, Icon, Press, Pulse, T, c } from './ui';
import UpdateSheet from './UpdateSheet';
import { checkUpdate, cleanOldUpdates, type Update } from './update';

/** On Home: looks for a newer build, shows a card, and opens the update window once by itself when the app is ready. */
export default function UpdateCard({ ready }: { ready: boolean }) {
  const [up, setUp] = useState<Update | null>(null);
  const [open, setOpen] = useState(false);
  const [offered, setOffered] = useState(false);
  useEffect(() => { cleanOldUpdates(); checkUpdate().then(setUp).catch(() => {}); }, []);
  useEffect(() => { if (ready && up && !offered) { setOffered(true); setOpen(true); } }, [ready, up, offered]);
  if (!up) return null;
  return (
    <>
      <FadeIn>
        <Press onPress={() => setOpen(true)} pressed={0.98} label="Update ready">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: c.purple, backgroundColor: c.purpleSoft }}>
            <Pulse><Icon name="cloud-download-outline" size={28} color={c.purple} /></Pulse>
            <View style={{ flex: 1 }}><T bold>Update ready</T><T size={12} color={c.dim}>{`Build ${up.build} · ${up.mb} MB`}</T></View>
            <Icon name="chevron-right" color={c.purple} />
          </Card>
        </Press>
      </FadeIn>
      <UpdateSheet update={up} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
