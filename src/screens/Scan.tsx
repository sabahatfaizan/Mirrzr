import { useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { Button, Card, T } from '../ui';
import type { Exam, Picks } from '../db';
import { getPhoto, readSheet } from '../api';

export default function Scan({ exam, done }: { exam: Exam; done: (picks: Picks, unclear: number[]) => void }) {
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const add = async (camera: boolean) => {
    try {
      const img = await getPhoto(camera);
      if (img) setImages(i => [...i, img]);
    } catch (e) { Alert.alert('Photo failed', (e as Error).message); }
  };
  const match = async () => {
    setBusy(true);
    try {
      const r = await readSheet(images, exam.total_q);
      if (r.unclear.length > exam.total_q * 0.15)
        Alert.alert('Retake the photo?', `${r.unclear.length} answers are unclear. Use better light, keep the sheet flat and move closer.`,
          [{ text: 'Retake', onPress: () => setImages([]) }, { text: 'Fix by hand', onPress: () => done(r.picks, r.unclear) }]);
      else done(r.picks, r.unclear);
    } catch (e) { Alert.alert('Scan failed', (e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <>
      <Card>
        <T bold size={18}>{exam.title}</T>
        <T dim>Keep the sheet flat, well lit, all question numbers visible.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {images.map((b, i) => <Image key={i} source={{ uri: `data:image/jpeg;base64,${b}` }} style={{ width: 90, height: 120, borderRadius: 8 }} />)}
        </View>
        <Button title="Take photo" disabled={busy} onPress={() => add(true)} />
        <Button ghost title="Choose from gallery" disabled={busy} onPress={() => add(false)} />
        {images.length > 0 && <Button ghost title="Clear photos" disabled={busy} onPress={() => setImages([])} />}
      </Card>
      <Button title={busy ? 'Reading your sheet…' : 'Match with key'} disabled={busy || !images.length} onPress={match} />
      <Button ghost title="Enter my answers by hand" disabled={busy} onPress={() => done({}, [])} />
    </>
  );
}
