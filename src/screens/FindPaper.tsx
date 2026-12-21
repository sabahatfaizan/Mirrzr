import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, FadeIn, Icon, Input, Press, Pulse, T, Title, c } from '../ui';
import PaperList, { PaperCard } from '../PaperList';
import { capturePages, identifyPaper } from '../ai';
import { getLevel, getLibrary } from '../libraryStore';
import { findByCode, matchHeading, type Paper } from '../library.ts';

const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();

/**
 * Step one of a scan: which paper is it? Three ways, none of them a long list to scroll: type the code, scan the paper
 * (the app reads its code, or its heading), or browse. Pages scanned here are kept and graded once the paper is chosen.
 */
export default function FindPaper({ onPick }: { onPick: (paper: Paper, pages: string[]) => void }) {
  const level = getLevel();
  const all = getLibrary().papers;
  const mine = all.filter(p => p.level === level);
  const [code, setCode] = useState('');
  const [pages, setPages] = useState<string[]>([]);
  const [maybe, setMaybe] = useState<Paper[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [browse, setBrowse] = useState(false);
  const pick = (p: Paper) => onPick(p, pages);

  const byCode = () => {
    const p = findByCode(all, code);
    if (p) pick(p);
    else Alert.alert('Code not found', `No paper has the code "${code.trim()}". Check it, scan the paper instead, or browse the list.`);
  };

  const scan = async () => {
    setBusy(true);
    setMaybe(null);
    try {
      const r = await capturePages(4);
      if (!r.pages.length) return;
      setPages(r.pages);
      const head = await identifyPaper(r.pages[0], { boards: uniq(mine.map(p => p.board)), subjects: uniq(mine.map(p => p.subject)) });
      const exact = head.code ? findByCode(all, head.code) : undefined;
      if (exact) return onPick(exact, r.pages);
      const near = matchHeading(mine, level, head);
      if (near.length) setMaybe(near);
      else Alert.alert('Could not tell which paper this is', 'There was no code the app knows, and the heading did not match a paper. Type the code, or pick the paper from the list. Your scanned pages are kept.');
    } catch (e) { Alert.alert('Could not read the paper', (e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Title>Find your paper</Title>
      <Card style={{ gap: 10 }}>
        <T bold>Paper code</T>
        <T color={c.dim} size={12}>Type the code of your paper. Capitals, spaces and dashes do not matter.</T>
        <Input placeholder="For example SSC-DHK-24-BAN1" autoCapitalize="characters" autoCorrect={false} value={code} onChangeText={setCode} onSubmitEditing={byCode} />
        <Button icon="check" title="Open paper" disabled={!code.trim()} onPress={byCode} />
      </Card>
      <Press onPress={scan} disabled={busy} label="Scan the paper to find it" pressed={0.97}>
        <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 24, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.purple }}>
          <Pulse><Icon name={busy ? 'timer-sand' : 'camera-outline'} size={44} color={c.purple} /></Pulse>
          <T bold>{busy ? 'Finding your paper…' : 'Scan the paper instead'}</T>
          <T center color={c.dim} size={12}>The app reads the code or the heading on the first page and finds the paper. These pages are then graded, so there is nothing to scan twice.</T>
        </Card>
      </Press>
      {pages.length > 0 && !busy && <T center color={c.dim} size={12}>{`${pages.length} scanned ${pages.length === 1 ? 'page is' : 'pages are'} ready.`}</T>}
      {maybe && (
        <FadeIn y={8}><View style={{ gap: 8 }}>
          <T bold>{maybe.length === 1 ? 'Is this your paper?' : 'Which of these is your paper?'}</T>
          {maybe.map(p => <PaperCard key={p.code} paper={p} onPress={() => pick(p)} />)}
        </View></FadeIn>
      )}
      <Button ghost icon="format-list-bulleted" title={browse ? 'Hide the list' : `Browse ${level} papers`} onPress={() => setBrowse(b => !b)} />
      {browse && <PaperList papers={mine} onPick={pick} empty={`No ${level} papers have been added yet.`} />}
    </>
  );
}
