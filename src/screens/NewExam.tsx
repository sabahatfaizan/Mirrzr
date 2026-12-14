import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, Input, Options, T } from '../ui';
import { parseKey, type Key } from '../parseKey.ts';
import { saveExam } from '../db';
import { getPhoto, pickPdf, readKey } from '../api';

export default function NewExam({ done }: { done: () => void }) {
  const [f, setF] = useState({ title: '', subtitle: '', subject: '', total: '30', marks: '1' });
  const [text, setText] = useState('');
  const [key, setKey] = useState<Key>({});
  const [busy, setBusy] = useState(false);
  const total = Math.min(Math.max(parseInt(f.total, 10) || 0, 0), 200);
  const filled = Array.from({ length: total }, (_, i) => i + 1).filter(q => key[q]).length;
  const extra = Object.keys(key).filter(q => Number(q) > total).length;

  const paste = () => {
    const r = parseKey(text);
    setKey(k => ({ ...k, ...r.key }));
    if (r.conflicts.length) Alert.alert('Check these', `Two different answers for: ${r.conflicts.join(', ')}`);
  };
  const scan = async (camera: boolean) => {
    try {
      const img = await getPhoto(camera);
      if (!img) return;
      setBusy(true);
      const found = await readKey({ images: [img] });
      setKey(k => ({ ...k, ...found }));
    } catch (e) { Alert.alert('Could not read the key', (e as Error).message); }
    finally { setBusy(false); }
  };
  const importPdf = async () => {
    try {
      const pdf = await pickPdf();
      if (!pdf) return;
      setBusy(true);
      const found = await readKey({ pdf });
      setKey(k => ({ ...k, ...found }));
    } catch (e) { Alert.alert('Could not read the key', (e as Error).message); }
    finally { setBusy(false); }
  };
  const save = () => {
    saveExam({ title: f.title.trim(), subtitle: f.subtitle.trim(), subject: f.subject.trim(), total_q: total, marks_per_q: Number(f.marks) || 1 }, key);
    done();
  };
  const trySave = () => extra
    ? Alert.alert('Extra answers', `The key has ${extra} answers past question ${total}. Save without them?`, [{ text: 'Cancel' }, { text: 'Save', onPress: save }])
    : save();

  return (
    <>
      <Card>
        <Input placeholder="Title (ICT MCQ Exam-01)" value={f.title} onChangeText={title => setF({ ...f, title })} />
        <Input placeholder="Subtitle (SSC Model Test 2027)" value={f.subtitle} onChangeText={subtitle => setF({ ...f, subtitle })} />
        <Input placeholder="Subject" value={f.subject} onChangeText={subject => setF({ ...f, subject })} />
        <T dim>Total questions</T>
        <Input keyboardType="number-pad" value={f.total} onChangeText={v => setF({ ...f, total: v })} />
        <T dim>Marks per question</T>
        <Input keyboardType="decimal-pad" value={f.marks} onChangeText={marks => setF({ ...f, marks })} />
      </Card>
      <Card>
        <T bold>Answer key</T>
        <Input multiline placeholder="1-B 2-C  or  ১. ক" value={text} onChangeText={setText} style={{ minHeight: 80 }} />
        <Button title="Read pasted text" onPress={paste} />
        <Button ghost title={busy ? 'Reading…' : 'Photograph the key'} disabled={busy} onPress={() => scan(true)} />
        <Button ghost title="Choose a photo" disabled={busy} onPress={() => scan(false)} />
        <Button ghost title="Import a PDF" disabled={busy} onPress={importPdf} />
      </Card>
      <T bold>{`Check the key: ${filled}/${total} filled`}</T>
      {Array.from({ length: total }, (_, i) => i + 1).map(q => (
        <Card key={q}>
          <T>{`Question ${q}: ${key[q] ?? 'not set'}`}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Options picked={key[q]} onPick={l => setKey(k => ({ ...k, [q]: l }))} />
          </View>
        </Card>
      ))}
      <Button title="Save exam" disabled={!f.title.trim() || !total || filled < total} onPress={trySave} />
    </>
  );
}
