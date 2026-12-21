import { ActivityIndicator, Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewProps, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { OTHER } from './data';

export const c = {
  bg: '#0B1020', bar: '#10182B', card: '#172139', head: '#202D46', line: '#31415E', text: '#F5F3E8', dim: '#A5B0C4',
  lime: '#C6F432', limeDeep: '#91B51E', limeSoft: '#29351A', green: '#C6F432', red: '#FF6B68', cyan: '#52D6E8', mint: '#52D6E8',
  orange: '#FF9A62', yellow: '#F5D76E', blue: '#78A9FF', coral: '#FF6B68', aqua: '#52D6E8',
};
export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];
export const Icon = ({ name, size = 22, color = c.text }: { name: IconName; size?: number; color?: string }) =>
  <MaterialCommunityIcons name={name} size={size} color={color} />;

export function T({ children, size = 14, color = c.text, bold, center, style }: { children: React.ReactNode; size?: number; color?: string; bold?: boolean; center?: boolean; style?: TextStyle }) {
  return <Text style={[{ fontSize: size, color, fontWeight: bold ? '700' : '400', textAlign: center ? 'center' : 'auto' }, style]}>{children}</Text>;
}

// ---- Motion: small animations on the native driver, used across the app ----
const APressable = Animated.createAnimatedComponent(Pressable);

/** A pressable that springs down a little when touched. */
export function Press({ children, onPress, disabled, style, label, hitSlop, role = 'button', pressed = 0.96, state }: {
  children: ReactNode; onPress?: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>; label?: string; hitSlop?: number;
  role?: 'button' | 'radio' | 'checkbox'; pressed?: number; state?: { checked?: boolean; selected?: boolean };
}) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x: number) => Animated.spring(v, { toValue: x, useNativeDriver: true, speed: 50, bounciness: 5 }).start();
  return (
    <APressable onPress={onPress} disabled={disabled} hitSlop={hitSlop} accessibilityRole={role} accessibilityLabel={label} accessibilityState={state}
      onPressIn={() => to(pressed)} onPressOut={() => to(1)} style={[style, { transform: [{ scale: v }] }]}>
      {children}
    </APressable>
  );
}

/** Fades and rises into place when it appears. delay staggers lists. */
export function FadeIn({ children, delay = 0, y = 14, style }: { children: ReactNode; delay?: number; y?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 360, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [y, 0] }) }] }, style]}>{children}</Animated.View>;
}
/** Delay for the nth item of a list: a short stagger that stops growing after the first screenful. */
export const stagger = (i: number) => Math.min(i, 8) * 55;

/** A slow, gentle breathing motion that draws the eye to the main action. */
export function Pulse({ children }: { children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) }] }}>{children}</Animated.View>;
}

/** Counts up from 0 to the given number. */
export function useCount(to: number, ms = 900) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const v = new Animated.Value(0);
    const id = v.addListener(({ value }) => setN(Math.round(value)));
    Animated.timing(v, { toValue: to, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [to]);
  return n;
}

/** A thin bar that fills to pct percent. */
export function GrowBar({ pct, color = c.green }: { pct: number; color?: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: Math.max(0, Math.min(100, pct)), duration: 900, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pct]);
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: c.head, overflow: 'hidden', alignSelf: 'stretch' }}>
      <Animated.View style={{ height: 8, borderRadius: 4, backgroundColor: color, width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

export const Card = ({ style, ...p }: ViewProps) => <View {...p} style={[s.card, style]} />;
export function Button({ title, onPress, disabled, busy, ghost, icon, label }: { title?: string; onPress: () => void; disabled?: boolean; busy?: boolean; ghost?: boolean; icon?: IconName; label?: string }) {
  return (
    <Press onPress={onPress} disabled={disabled || busy} label={label ?? title} style={[s.button, ghost ? s.ghost : null, disabled && { opacity: 0.45 }]}>
      {busy ? <ActivityIndicator color="#0B1020" size="small" /> : icon ? <Icon name={icon} size={title ? 18 : 22} color={ghost ? c.lime : '#0B1020'} /> : null}
      {title ? <T bold color={ghost ? c.text : '#0B1020'}>{title}</T> : null}
    </Press>
  );
}
export const Input = (p: TextInputProps) => <TextInput placeholderTextColor={c.dim} {...p} style={[s.input, p.style]} />;

export function Chips({ all, values, value, set }: { all: string; values: string[]; value: string; set: (v: string) => void }) {
  const list = [...new Set(values.filter(Boolean))];
  if (!list.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {['', ...list].map(v => (
        <Pressable key={v} onPress={() => set(v)} style={[s.chip, value === v && { backgroundColor: c.lime, borderColor: c.lime }]}>
          <T size={13}>{v || all}</T>
        </Pressable>
      ))}
    </View>
  );
}
export function Logo({ size = 34 }: { size?: number }) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 12 }).start(); }, []);
  return (
    <View accessibilityLabel="MCQ Grader" accessibilityRole="image" style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ width: size * 0.55, height: size * 0.55, transform: [{ scale: pop }] }}>
        <View style={{ position: 'absolute', width: size * 0.16, height: size * 0.34, borderRadius: size * 0.08, backgroundColor: '#0B1020', left: size * 0.07, top: size * 0.19, transform: [{ rotate: '-43deg' }] }} />
        <View style={{ position: 'absolute', width: size * 0.16, height: size * 0.57, borderRadius: size * 0.08, backgroundColor: '#0B1020', left: size * 0.31, top: -size * 0.01, transform: [{ rotate: '43deg' }] }} />
      </Animated.View>
    </View>
  );
}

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
      <Press onPress={() => setOpen(true)} label={`${label}: ${value || allLabel || 'choose'}`} pressed={0.98}
        style={[s.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <T color={value ? c.text : c.dim}>{value || allLabel || 'Choose'}</T>
        <Icon name="chevron-down" size={20} color={c.dim} />
      </Press>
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
    <T color={on ? c.lime : c.text} bold={on}>{text}</T>
    {on && <Icon name="check" size={20} color={c.lime} />}
  </Pressable>
);

/** A large square tap target: an icon with one short word. */
export function BigAction({ icon, label, onPress, disabled, active }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <Press onPress={onPress} disabled={disabled} label={label} pressed={0.94}
      style={{ flex: 1, alignItems: 'center', gap: 8, paddingVertical: 18, borderRadius: 14, backgroundColor: active ? c.limeSoft : c.card, borderWidth: 1, borderColor: active ? c.lime : c.line, opacity: disabled ? 0.45 : 1 }}>
      <Icon name={icon} size={32} color={c.lime} />
      <T size={13} bold>{label}</T>
    </Press>
  );
}

export const Title = ({ children }: { children: string }) => (
  <View style={{ alignItems: 'center', gap: 6, marginVertical: 6 }}>
    <T size={19} bold>{children}</T>
    <View style={{ width: 46, height: 2, backgroundColor: c.line }} />
  </View>
);

const s = StyleSheet.create({
  card: { backgroundColor: c.card, borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: c.line, elevation: 5 },
  button: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.lime, borderRadius: 15, paddingVertical: 13, paddingHorizontal: 18 },
  ghost: { backgroundColor: c.limeSoft, borderWidth: 1, borderColor: c.limeDeep },
  input: { color: c.text, backgroundColor: c.bar, borderWidth: 1, borderColor: c.line, borderRadius: 8, padding: 11 },
  chip: { borderWidth: 1, borderColor: c.line, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 14 },
});
