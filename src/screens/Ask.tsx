import { useState } from 'react';
import { Alert } from 'react-native';
import { Button, Card, Input, T } from '../ui';
import { ask, getPhoto, type Message } from '../api';

export default function Ask({ q, picked, answer }: { q: number; picked: string; answer: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [image, setImage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const photo = async () => {
    try { setImage((await getPhoto(true)) ?? undefined); }
    catch (e) { Alert.alert('Photo failed', (e as Error).message); }
  };
  const send = async () => {
    const next: Message[] = [...messages, { role: 'user', text: text.trim() || 'Why is the key answer right?' }];
    setBusy(true);
    try {
      const reply = await ask({ q, picked, answer }, next, image ? [image] : []);
      setMessages([...next, { role: 'assistant', text: reply }]);
      setText('');
    } catch (e) { Alert.alert('Could not ask', (e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Card>
      {messages.map((m, i) => <T key={i} dim={m.role === 'user'}>{m.text}</T>)}
      <Input multiline placeholder="Type the question, or photograph it" value={text} onChangeText={setText} />
      {!messages.length && <Button ghost title={image ? 'Photo added ✓' : 'Photograph the question'} onPress={photo} />}
      <Button title={busy ? 'Thinking…' : 'Ask'} disabled={busy || messages.length >= 11} onPress={send} />
    </Card>
  );
}
