import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewProps } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import { OTHER } from './data';

export const c = {
  bg: '#141414', bar: '#1a1a1a', card: '#1f1f1f', head: '#2a2a2a', line: '#333333', text: '#f1f1f1', dim: '#9a9a9a',
  purple: '#8e5cc4', purpleDeep: '#5b3785', purpleSoft: '#2a2033', green: '#14b81f', red: '#f85552', cyan: '#1fb6d5', mint: '#3ecf8e',
  orange: '#f5874f', yellow: '#d8c53a', blue: '#5b93f0',
};
export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];
export const Icon = ({ name, size = 22, color = c.text }: { name: IconName; size?: number; color?: string }) =>
  <MaterialCommunityIcons name={name} size={size} color={color} />;

export function T({ children, size = 14, color = c.text, bold, center, style }: { children: React.ReactNode; size?: number; color?: string; bold?: boolean; center?: boolean; style?: TextStyle }) {
  return <Text style={[{ fontSize: size, color, fontWeight: bold ? '700' : '400', textAlign: center ? 'center' : 'auto' }, style]}>{children}</Text>;
}
export const Card = ({ style, ...p }: ViewProps) => <View {...p} style={[s.card, style]} />;
export function Button({ title, onPress, disabled, busy, ghost, icon }: { title: string; onPress: () => void; disabled?: boolean; busy?: boolean; ghost?: boolean; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" android_ripple={{ color: '#ffffff22' }}
      style={[s.button, ghost ? s.ghost : null, disabled && { opacity: 0.45 }]}>
      {busy ? <ActivityIndicator color="#fff" size="small" /> : icon ? <Icon name={icon} size={18} /> : null}
      <T bold>{title}</T>
    </Pressable>
  );
}
export const Input = (p: TextInputProps) => <TextInput placeholderTextColor={c.dim} {...p} style={[s.input, p.style]} />;

export function Chips({ all, values, value, set }: { all: string; values: string[]; value: string; set: (v: string) => void }) {
  const list = [...new Set(values.filter(Boolean))];
  if (!list.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {['', ...list].map(v => (
        <Pressable key={v} onPress={() => set(v)} style={[s.chip, value === v && { backgroundColor: c.purple, borderColor: c.purple }]}>
          <T size={13}>{v || all}</T>
        </Pressable>
      ))}
    </View>
  );
}
export const Logo = ({ size = 34 }: { size?: number }) => <Image source={require('../assets/logo.png')} style={{ width: size, height: size, borderRadius: size * 0.22 }} accessibilityLabel="MCQ Grader" />;

/** A dropdown. value '' means "all" (or nothing chosen). allowOther adds a typed entry; the typed text is passed to onChange. */
export function Select({ label, value, options, onChange, allLabel, allowOther }: { label: string; value: string; options: string[]; onChange: (v: string) => void; allLabel?: string; allowOther?: boolean }) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [other, setOther] = useState('');
  const custom = !!value && !options.includes(value);
  const choose = (v: string) => { setOpen(false); setTyping(false); onChange(v); };
  return (
    <View style={{ gap: 4 }}>
      <T size={12} color={c.dim}>{label}</T>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}: ${value || allLabel || 'choose'}`}
        style={[s.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <T color={value ? c.text : c.dim}>{value || allLabel || 'Choose'}</T>
        <Icon name="chevron-down" size={20} color={c.dim} />
      </Pressable>
      {custom && <T size={11} color={c.dim}>Typed by you</T>}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: '#000a', justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '75%', paddingBottom: 12 }} onPress={() => {}}>
            <T bold style={{ padding: 16 }}>{label}</T>
            <ScrollView keyboardShouldPersistTaps="handled">
              {allLabel !== undefined && <Row text={allLabel} on={!value} onPress={() => choose('')} />}
              {options.map(o => <Row key={o} text={o} on={value === o} onPress={() => choose(o)} />)}
              {allowOther && !typing && <Row text={OTHER} on={custom} onPress={() => { setOther(custom ? value : ''); setTyping(true); }} />}
              {allowOther && typing && (
                <View style={{ padding: 14, gap: 8 }}>
                  <Input autoFocus placeholder="Type it here" value={other} onChangeText={setOther} />
                  <Button title="Use this" disabled={!other.trim()} onPress={() => choose(other.trim())} />
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
const Row = ({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: 1, borderColor: c.line }}>
    <T color={on ? c.purple : c.text} bold={on}>{text}</T>
    {on && <Icon name="check" size={20} color={c.purple} />}
  </Pressable>
);

/** A large square tap target: an icon with one short word. */
export function BigAction({ icon, label, onPress, disabled, active }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} android_ripple={{ color: '#ffffff22' }}
      style={{ flex: 1, alignItems: 'center', gap: 8, paddingVertical: 18, borderRadius: 14, backgroundColor: active ? c.purpleSoft : c.card, borderWidth: 1, borderColor: active ? c.purple : c.line, opacity: disabled ? 0.45 : 1 }}>
      <Icon name={icon} size={32} color={c.purple} />
      <T size={13} bold>{label}</T>
    </Pressable>
  );
}

export const Title = ({ children }: { children: string }) => (
  <View style={{ alignItems: 'center', gap: 6, marginVertical: 6 }}>
    <T size={19} bold>{children}</T>
    <View style={{ width: 46, height: 2, backgroundColor: c.line }} />
  </View>
);

const s = StyleSheet.create({
  card: { backgroundColor: c.card, borderRadius: 12, padding: 14, gap: 8, elevation: 3 },
  button: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.purple, borderRadius: 8, paddingVertical: 12, paddingHorizontal: 18 },
  ghost: { backgroundColor: c.purpleSoft, borderWidth: 1, borderColor: c.purpleDeep },
  input: { color: c.text, backgroundColor: c.bar, borderWidth: 1, borderColor: c.line, borderRadius: 8, padding: 11 },
  chip: { borderWidth: 1, borderColor: c.line, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 14 },
});
