import { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, FadeIn, Icon, Press, T, c, type IconName } from './ui';
import { currentBuild, useUpdateDownload, type Update } from './update';

const LILAC = '#b7a6ff';

/** The update window: slides up, shows what is coming, fills a bar while it downloads, then opens the installer. */
export default function UpdateSheet({ update, visible, onClose }: { update: Update; visible: boolean; onClose: () => void }) {
  const { state, start, install, cancel, openInBrowser } = useUpdateDownload(update);
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(0)).current;
  const fill = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const busy = state.phase === 'downloading';

  useEffect(() => {
    Animated.spring(slide, { toValue: visible ? 1 : 0, useNativeDriver: true, speed: 14, bounciness: 6 }).start();
  }, [visible]);
  useEffect(() => {
    Animated.timing(fill, { toValue: state.pct ?? 0, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [state.pct]);
  useEffect(() => {
    pop.setValue(0);
    if (state.phase === 'ready' || state.phase === 'failed') Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 14 }).start();
  }, [state.phase]);
  useEffect(() => {
    if (!busy) return;
    spin.setValue(0);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [busy]);

  const icon: IconName = state.phase === 'ready' ? 'check-bold' : state.phase === 'failed' ? 'alert-outline' : 'cloud-download-outline';
  const tint = state.phase === 'ready' ? c.green : state.phase === 'failed' ? c.red : c.purple;
  const title = state.phase === 'downloading' ? 'Downloading…' : state.phase === 'ready' ? 'Ready to install' : state.phase === 'failed' ? 'Update failed' : 'Update available';
  const mb = (b: number) => (b / 1e6).toFixed(1);
  const close = () => { if (!busy) onClose(); };

  return (
    <Modal transparent visible={visible} animationType="none" onRequestClose={close} statusBarTranslucent>
      <Animated.View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', opacity: slide, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }],
        backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderBottomWidth: 0, borderColor: c.line,
        paddingHorizontal: 22, paddingTop: 12, paddingBottom: 20 + insets.bottom, gap: 16 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.line }} />

        <View style={{ alignItems: 'center', gap: 10, paddingTop: 6 }}>
          <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ position: 'absolute', width: 96, height: 96, borderRadius: 48, backgroundColor: c.purpleSoft }} />
            <View style={{ position: 'absolute', width: 96, height: 96, borderRadius: 48, borderWidth: 1.5, borderColor: 'rgba(142,92,196,0.25)' }} />
            {busy && (
              <Animated.View style={{ position: 'absolute', width: 96, height: 96, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
                <View style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderColor: 'transparent', borderTopColor: c.purple, borderRightColor: LILAC }} />
              </Animated.View>
            )}
            <Animated.View style={{ transform: [{ scale: state.phase === 'idle' || busy ? 1 : pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
              <Icon name={icon} size={42} color={tint} />
            </Animated.View>
          </View>
          <T bold size={21}>{title}</T>
          <T color={c.dim} size={13} center>{`Build ${update.build} · ${update.mb} MB${currentBuild() ? ` · you have ${currentBuild()}` : ''}`}</T>
        </View>

        {(busy || state.phase === 'ready') && (
          <FadeIn y={6} style={{ gap: 6 }}>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: c.head, overflow: 'hidden' }}>
              <Animated.View style={{ height: 10, borderRadius: 5, backgroundColor: state.phase === 'ready' ? c.green : c.purple,
                width: fill.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={12} color={c.dim}>{`${mb(state.got)} of ${mb(update.bytes)} MB`}</T>
              <T size={12} bold color={c.text}>{`${state.pct ?? 0}%`}</T>
            </View>
          </FadeIn>
        )}

        {state.phase === 'idle' && (
          <View style={{ gap: 10 }}>
            {([['database-check-outline', 'Your answer keys and results are kept'], ['swap-horizontal', 'The new version replaces the old one'], ['shield-check-outline', 'Same signed app, nothing else changes']] as [IconName, string][]).map(([i, t], n) => (
              <FadeIn key={t} delay={90 + n * 70} y={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.purpleSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={i} size={18} color={c.purple} /></View>
                <T size={13} style={{ flex: 1 }}>{t}</T>
              </FadeIn>
            ))}
          </View>
        )}
        {state.phase === 'ready' && <T size={12} color={c.dim} center>The installer should open. If it does not, tap Install.</T>}
        {state.phase === 'failed' && <T size={12} color={c.dim} center>{state.message}</T>}

        <View style={{ gap: 8 }}>
          {state.phase === 'idle' && <Button icon="download" title="Update now" onPress={start} />}
          {state.phase === 'ready' && <Button icon="cellphone-arrow-down" title="Install" onPress={install} />}
          {state.phase === 'failed' && <Button icon="refresh" title="Try again" onPress={start} />}
          {state.phase === 'failed' && <Button ghost icon="open-in-new" title="Open in browser" onPress={openInBrowser} />}
          {busy ? <Button ghost icon="close" title="Cancel" onPress={cancel} /> : <Button ghost title={state.phase === 'ready' ? 'Close' : 'Later'} onPress={onClose} />}
        </View>
      </Animated.View>
    </Modal>
  );
}
