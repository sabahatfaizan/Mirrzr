import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';

// The opening screen: the Cznnect mark inside two quiet rings. A bright arc with a glowing head sweeps round the inner
// ring, a few slow dots drift round the outer ring, and a bar fills with a percentage. The colours are the mark's own
// (blue to lilac). The app is already loading underneath; the screen fades away when the bar is full.
const BLUE = '#5b97ff', BLUE_DEEP = '#3f7ff5', LILAC = '#b7a6ff';
const OUTER = 216, INNER = 176, STAGE = 240, BAR = 208, MS = 3200;
const spin = (v: Animated.Value, ms: number) => Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true })).start();
const turn = (v: Animated.Value, reverse = false) => ({ transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: reverse ? ['360deg', '0deg'] : ['0deg', '360deg'] }) }] });

export default function Splash({ onDone }: { onDone: () => void }) {
  const sweep = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const logo = useRef(new Animated.Value(0)).current;
  const fill = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [pct, setPct] = useState(0);

  useEffect(() => {
    spin(sweep, 1900);
    spin(orbit, 16000);
    Animated.spring(logo, { toValue: 1, delay: 120, useNativeDriver: true, speed: 8, bounciness: 9 }).start();
    const id = fill.addListener(({ value }) => setPct(p => (Math.round(value) === p ? p : Math.round(value))));
    Animated.timing(fill, { toValue: 100, duration: MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
      Animated.timing(fade, { toValue: 0, duration: 380, delay: 250, useNativeDriver: true }).start(onDone);
    });
    return () => fill.removeListener(id);
  }, []);

  const ring = (size: number, color: string, width: number) => ({ position: 'absolute' as const, width: size, height: size, borderRadius: size / 2, borderWidth: width, borderColor: color });
  const dot = (angle: number, r: number, size: number, color: string) => ({
    position: 'absolute' as const, width: size, height: size, borderRadius: size / 2, backgroundColor: color,
    left: OUTER / 2 + r * Math.cos(angle) - size / 2, top: OUTER / 2 + r * Math.sin(angle) - size / 2,
  });

  return (
    <Animated.View accessibilityRole="progressbar" accessibilityLabel="Loading MCQ Grader" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, opacity: fade, backgroundColor: '#0e1016', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(63,127,245,0.10)' }} />
        <View style={{ position: 'absolute', width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(91,151,255,0.10)' }} />
        <View style={ring(OUTER, 'rgba(63,127,245,0.16)', 1)} />
        <Animated.View style={[{ position: 'absolute', width: OUTER, height: OUTER }, turn(orbit, true)]}>
          {[-1.5, 0.55, 2.5].map(a => <View key={a} style={dot(a, OUTER / 2, 5, LILAC)} />)}
        </Animated.View>
        <View style={ring(INNER, 'rgba(63,127,245,0.2)', 1.5)} />
        <Animated.View style={[{ position: 'absolute', width: INNER, height: INNER }, turn(sweep)]}>
          <View style={{ ...ring(INNER, 'transparent', 3), borderTopColor: 'rgba(91,151,255,0.45)', borderRightColor: BLUE, borderLeftColor: 'transparent', borderBottomColor: 'transparent' }} />
          <View style={{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: LILAC, shadowColor: LILAC, shadowOpacity: 1, shadowRadius: 8, elevation: 8,
            left: INNER / 2 + (INNER / 2) * Math.cos(Math.PI / 4) - 5, top: INNER / 2 + (INNER / 2) * Math.sin(Math.PI / 4) - 5 }} />
        </Animated.View>
        <Animated.Image source={require('../assets/cznnect-mark.png')} style={{ width: 96, height: 96, opacity: logo, transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }} />
      </View>
      <View style={{ width: BAR, height: 5, borderRadius: 3, marginTop: 28, backgroundColor: 'rgba(63,127,245,0.18)', overflow: 'hidden' }}>
        <Animated.View style={{ height: 5, borderRadius: 3, backgroundColor: BLUE, width: fill.interpolate({ inputRange: [0, 100], outputRange: [0, BAR] }) }} />
      </View>
      <Text style={{ color: '#9aa4b8', fontSize: 12, fontWeight: '600', marginTop: 8, fontVariant: ['tabular-nums'] }}>{pct}%</Text>
      <Text style={{ position: 'absolute', bottom: 28, color: '#6b7488', fontSize: 11, letterSpacing: 0.4 }}>© Sabahat Faizan 2027</Text>
    </Animated.View>
  );
}
