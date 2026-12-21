import { useState } from 'react';
import { View } from 'react-native';
import { Card, FadeIn, Icon, Input, Press, T, c, stagger } from './ui';
import { normCode, type Paper } from './library.ts';

/** One paper: its title, details and its code. */
export function PaperCard({ paper, onPress, onDelete }: { paper: Paper; onPress: () => void; onDelete?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <Press onPress={onPress} label={`${paper.title}, code ${paper.code}`} pressed={0.98} style={{ flex: 1 }}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <T bold size={15}>{paper.title}</T>
          <T color={c.dim} size={12}>{[paper.board, paper.school, paper.year, `${paper.total} Q`].filter(Boolean).join(' · ')}</T>
        </View>
        <View style={{ backgroundColor: c.limeSoft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}><T size={12} color={c.lime} bold>{paper.code}</T></View>
        <Icon name="chevron-right" color={c.dim} />
      </Card>
    </Press>
    {onDelete && <Press onPress={onDelete} label={`Delete ${paper.code}`} hitSlop={10} style={{ padding: 10, borderRadius: 12, backgroundColor: '#3A2630' }}><Icon name="trash-can-outline" color={c.red} size={20} /></Press>}
    </View>
  );
}

/** A searchable list of papers. The search also finds a code typed with different spacing or dashes. */
export default function PaperList({ papers, onPick, empty, onDelete }: { papers: Paper[]; onPick: (p: Paper) => void; empty: string; onDelete?: (p: Paper) => void }) {
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const code = normCode(q);
  const shown = papers.filter(p => !needle || [p.title, p.board, p.school, p.subject, p.year].join(' ').toLowerCase().includes(needle) || (!!code && normCode(p.code).includes(code)));
  return (
    <>
      {papers.length > 5 && <Input placeholder="Search by code, subject, board, school…" autoCapitalize="none" autoCorrect={false} value={q} onChangeText={setQ} />}
      {!papers.length && (
        <Card style={{ alignItems: 'center', gap: 10, padding: 24 }}>
          <Icon name="file-document-outline" size={40} color={c.dim} />
          <T center color={c.dim}>{empty}</T>
        </Card>
      )}
      {papers.length > 0 && !shown.length && <T center color={c.dim}>No paper matches “{q.trim()}”.</T>}
      {shown.slice(0, 60).map((p, i) => <FadeIn key={p.code} delay={stagger(i)}><PaperCard paper={p} onPress={() => onPick(p)} onDelete={onDelete ? () => onDelete(p) : undefined} /></FadeIn>)}
      {shown.length > 60 && <T center color={c.dim} size={12}>Showing 60 of {shown.length}. Search to narrow the list.</T>}
    </>
  );
}
