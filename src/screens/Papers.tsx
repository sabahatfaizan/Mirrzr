import { useState } from 'react';
import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { T, Title, c } from '../ui';
import PaperList from '../PaperList';
import { getLevel, getLibrary, isCreator, refreshLibrary } from '../libraryStore';
import type { Paper } from '../library.ts';
import { SERVER } from '../config';

/** Every paper in the library for the student's level. Creator mode adds server-backed delete controls. */
export default function Papers({ pick }: { pick: (p: Paper) => void }) {
  const level = getLevel();
  const [, redraw] = useState(0);
  const canDelete = isCreator() && !!SecureStore.getItem('admin_token') && !!SERVER.trim();
  const remove = (paper: Paper) => Alert.alert('Delete shared paper?', `${paper.title} (${paper.code}) will be removed for every student.`,
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => {
      try {
        const url = SERVER.trim().replace(/\/+$/, '');
        const res = await fetch(`${url}/library/papers/${encodeURIComponent(paper.code)}`, {
          method: 'DELETE', headers: { 'x-admin-token': SecureStore.getItem('admin_token') ?? '' }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Server error (${res.status}).`);
        await refreshLibrary();
        redraw(n => n + 1);
      } catch (e) { Alert.alert('Could not delete paper', (e as Error).message); }
    } }]);
  const papers = getLibrary().papers.filter(p => p.level === level);
  return (
    <>
      <Title>{`${level} papers`}</Title>
      <T center color={c.dim} size={12}>Each paper has a code. Type the code when you scan and the answers are found for you.</T>
      {canDelete && <T center color={c.lime} size={11}>Creator mode · tap the bin beside a paper to remove it for everyone.</T>}
      <PaperList papers={papers} onPick={pick} onDelete={canDelete ? remove : undefined} empty={`No ${level} papers have been added yet. Check back soon.`} />
    </>
  );
}
