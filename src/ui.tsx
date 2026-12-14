import { Pressable, Text, TextInput, View, type TextInputProps, type ViewProps } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, tone } from './theme';
import { tr } from './i18n';

export function Card({ style, ...p }: ViewProps) {
  const t = useTheme();
  return <View {...p} style={[{ backgroundColor: t.card, borderRadius: 14, padding: 14, gap: 8 }, style]} />;
}
export function T({ children, size = 15, dim, color, bold, center }: { children: React.ReactNode; size?: number; dim?: boolean; color?: string; bold?: boolean; center?: boolean }) {
  const t = useTheme();
  return <Text style={{ fontSize: size, color: color ?? (dim ? t.dim : t.text), fontWeight: bold ? '700' : '400', textAlign: center ? 'center' : 'auto' }}>{typeof children === 'string' ? tr(children) : children}</Text>;
}
export function Button({ title, onPress, disabled, ghost }: { title: string; onPress: () => void; disabled?: boolean; ghost?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={{ padding: 14, borderRadius: 12, alignItems: 'center', opacity: disabled ? 0.5 : 1, backgroundColor: ghost ? 'transparent' : tone.green, borderWidth: 1, borderColor: tone.green }}>
      <Text style={{ fontWeight: '700', color: ghost ? tone.green : '#06210f' }}>{tr(title)}</Text>
    </Pressable>
  );
}
export function Input(p: TextInputProps) {
  const t = useTheme();
  return <TextInput placeholderTextColor={t.dim} {...p} style={[{ color: t.text, borderWidth: 1, borderColor: t.line, borderRadius: 10, padding: 10 }, p.style]} />;
}
export function Options({ picked, answer, onPick }: { picked: string | null | undefined; answer?: string; onPick: (l: 'A' | 'B' | 'C' | 'D') => void }) {
  const t = useTheme();
  return (
    <>
      {(['A', 'B', 'C', 'D'] as const).map(l => {
        const mine = picked === l;
        const right = answer === l;
        const fill = !mine ? 'transparent' : answer && !right ? tone.red : tone.grey;
        return (
          <Pressable key={l} onPress={() => { Haptics.selectionAsync(); onPick(l); }} accessibilityRole="button" accessibilityLabel={`Option ${l}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, borderRadius: 10, borderWidth: 1, borderColor: right ? tone.green : 'transparent' }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: t.line, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: mine ? '#fff' : t.text }}>{l}</Text>
            </View>
            {right && <Text style={{ color: tone.green }}>{`${tr('Correct')} ✓`}</Text>}
          </Pressable>
        );
      })}
    </>
  );
}
