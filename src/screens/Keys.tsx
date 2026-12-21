import { View } from 'react-native';
import { Button, Card, FadeIn, Icon, T, Title, c } from '../ui';
import { getLibrary, getLevel } from '../libraryStore';
import { SERVER } from '../config';

/** Creator landing page for the shared answer library. Papers themselves live on the Worker, not in local SQLite. */
export default function Keys({ add }: { add: () => void }) {
  const level = getLevel();
  const papers = getLibrary().papers;
  const count = papers.filter(p => p.level === level).length;
  return (
    <>
      <Title>Creator tools</Title>
      <FadeIn><Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="database-outline" size={30} color={c.lime} />
          <View style={{ flex: 1 }}>
            <T bold size={17}>Shared answer library</T>
            <T size={12} color={c.dim}>{`${papers.length} papers across SSC and HSC`}</T>
          </View>
        </View>
        <T color={c.dim} size={12}>Upload a board answer-key PDF or photo. The app will extract each paper separately, then let you review and correct every answer before sharing it with students.</T>
        <Button icon="file-pdf-box" title="Upload PDF or photo" onPress={add} />
      </Card></FadeIn>
      <FadeIn delay={80}><Card>
        <T bold>Current level: {level || 'Not selected'}</T>
        <T color={c.dim} size={12}>{count} shared paper(s) are available for this level.</T>
        <T color={SERVER.trim() ? c.lime : c.orange} size={12}>{SERVER.trim() ? 'Cloudflare Worker URL configured.' : 'Worker URL not configured yet. Uploading is unavailable until SERVER is set.'}</T>
      </Card></FadeIn>
    </>
  );
}
