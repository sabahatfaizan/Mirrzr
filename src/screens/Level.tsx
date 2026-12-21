import { View } from 'react-native';
import { Card, FadeIn, Logo, Press, T, c } from '../ui';
import { LEVELS, type Level as LevelId } from '../library.ts';

const CLASSES: Record<LevelId, string> = { SSC: 'Class 9–10', HSC: 'Class 11–12' };

/** Shown once, the first time the app opens. */
export default function Level({ onPick }: { onPick: (l: LevelId) => void }) {
  return (
    <>
      <FadeIn><View style={{ alignItems: 'center', gap: 10, marginTop: 24, marginBottom: 8 }}>
        <Logo size={72} />
        <T bold size={22}>Welcome</T>
        <T center color={c.dim}>Which level are you studying? You can change this later in Settings.</T>
      </View></FadeIn>
      {LEVELS.map((l, i) => (
        <FadeIn key={l} delay={150 + i * 90}><Press onPress={() => onPick(l)} label={l} pressed={0.97}>
          <Card style={{ alignItems: 'center', paddingVertical: 26, borderWidth: 1, borderColor: c.purpleDeep }}>
            <T bold size={26} color="#d8b9ff">{l}</T>
            <T color={c.dim}>{CLASSES[l]}</T>
          </Card>
        </Press></FadeIn>
      ))}
    </>
  );
}
