import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Extrapolation, interpolate, LayoutAnimationConfig, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Tap } from '@/components/tap';
import { Field, Icon, SwapText, Txt } from '@/components/text';
import { PrimaryButton } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { bump, tick } from '@/lib/haptics';
import { DURATION, EASE, REFLOW } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

/** Where a flick would come to rest if it kept slowing down. */
function project(velocity: number) {
  'worklet';
  return ((velocity / 1000) * 0.998) / (1 - 0.998);
}

/**
 * A panel that slides up from the bottom while the screen behind it dims. Close it with the
 * close button, by tapping outside, or by dragging its top edge down.
 */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const styles = useStyles();
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  // Stays true while the panel slides out, so it isn't torn down mid-animation.
  const [mounted, setMounted] = useState(visible);
  // Keeps the last content on the panel while it slides out, after the screen has already cleared it.
  const [kept, setKept] = useState({ title, children });
  if (visible && !mounted) setMounted(true);
  if (visible && (kept.title !== title || kept.children !== children)) setKept({ title, children });
  const shown = visible ? { title, children } : kept;

  const height = useSharedValue(screen);
  const y = useSharedValue(screen);
  const start = useSharedValue(0);
  // With reduced motion the panel fades in place instead of sliding.
  const fade = useSharedValue(0);

  // Browsers replay a fading part of the sheet over the screen when it is removed together with the sheet,
  // so there the contents go first, with everything hidden, and the sheet follows.
  const emptied = !visible && kept.children === null;
  useEffect(() => {
    if (!emptied || !mounted) return;
    const timer = setTimeout(() => setMounted(false), DURATION.small);
    return () => clearTimeout(timer);
  }, [emptied, mounted]);

  useEffect(() => {
    const finish = () => (process.env.EXPO_OS === 'web' ? setKept({ title: '', children: null }) : setMounted(false));
    const unmount = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(finish);
    };
    if (reduced) {
      y.set(0);
      fade.set(withTiming(visible ? 1 : 0, { duration: DURATION.small }, visible ? undefined : unmount));
    } else {
      fade.set(1);
      y.set(
        visible
          ? withTiming(0, { duration: DURATION.sheet, easing: EASE.sheet })
          : withTiming(height.get(), { duration: DURATION.move, easing: EASE.sheet }, unmount),
      );
    }
  }, [visible, reduced, y, fade, height]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-8, 8])
        .onStart(() => {
          cancelAnimation(y);
          start.set(y.get());
        })
        .onUpdate((e) => {
          const next = start.get() + e.translationY;
          // Down follows the finger; past the top it resists.
          y.set(next >= 0 ? next : next * 0.15);
        })
        .onEnd((e) => {
          if (y.get() + project(e.velocityY) > height.get() * 0.4) {
            scheduleOnRN(onClose);
          } else {
            y.set(withSpring(0, { duration: 300, dampingRatio: 0.8, velocity: e.velocityY }));
            scheduleOnRN(bump);
          }
        }),
    [onClose, y, start, height],
  );

  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }], opacity: fade.get() }));
  const backdrop = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [0, height.get()], [1, 0], Extrapolation.CLAMP) * fade.get(),
  }));

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={[styles.fill, emptied && styles.hidden]}>
        <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={styles.root}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdrop]} pointerEvents={visible ? 'auto' : 'none'}>
            <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
          </Animated.View>
          <Animated.View
            accessibilityViewIsModal
            onLayout={(e) => height.set(e.nativeEvent.layout.height)}
            style={[styles.place, panel]}>
            {/* Grows and shrinks with what is in it. Browsers would stretch the text while doing so. */}
            <Animated.View layout={process.env.EXPO_OS === 'web' ? undefined : REFLOW} style={[styles.panel, { paddingBottom: insets.bottom + Spacing.lg }]}>
              <GestureDetector gesture={pan}>
                <View style={styles.handle} collapsable={false}>
                  <View style={styles.grabber} />
                  <View style={styles.header}>
                    <SwapText containerStyle={styles.fill} style={styles.title} numberOfLines={1}>
                      {shown.title}
                    </SwapText>
                    <Tap hitSlop={12} onPress={onClose} accessibilityLabel="Close">
                      <Icon name="close" size={24} color={c.textSecondary} />
                    </Tap>
                  </View>
                </View>
              </GestureDetector>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
                {/* The panel brings its first content in with it; only later changes animate on their own. */}
                <LayoutAnimationConfig skipEntering skipExiting>
                  {shown.children}
                </LayoutAnimationConfig>
              </ScrollView>
            </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** A list of choices. The check fades in on the one you pick. */
export function OptionList<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; left?: ReactNode }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup">
      {options.map((o) => (
        <Tap
          key={o.value}
          feel="row"
          accessibilityRole="radio"
          accessibilityState={{ checked: o.value === value }}
          onPress={() => {
            tick();
            onChange(o.value);
          }}
          style={styles.option}>
          {o.left}
          <Txt style={styles.optionText}>{o.label}</Txt>
          <Animated.View
            style={{
              opacity: o.value === value ? 1 : 0,
              transform: [{ scale: o.value === value ? 1 : 0.8 }],
              transitionProperty: ['opacity', 'transform'],
              transitionDuration: DURATION.press,
            }}>
            <Icon name="checkmark" size={22} color={c.accent} />
          </Animated.View>
        </Tap>
      ))}
    </View>
  );
}

/**
 * Remembers a choice for a moment before acting on it, so the check mark is seen to move before
 * the sheet leaves. `picked` is what to show as chosen meanwhile.
 */
export function usePick<T>(act: (value: T) => void) {
  const [picked, setPicked] = useState<T | null>(null);
  const pick = (value: T) => {
    if (picked !== null) return;
    setPicked(value);
    setTimeout(() => {
      act(value);
      setPicked(null);
    }, DURATION.press + 20);
  };
  return { picked, pick };
}

type TextSheetProps = {
  title: string;
  initial: string;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'decimal-pad';
  hint?: string;
  onSave: (value: string) => void;
};

/** A sheet with one text field and a Save button. Saving an empty field passes an empty string. */
export function TextSheet({ visible, onClose, ...form }: TextSheetProps & { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} title={form.title} onClose={onClose}>
      {/* Remounting on open resets the field to the current value. */}
      {visible ? <TextForm {...form} /> : null}
    </Sheet>
  );
}

function TextForm({ title, initial, placeholder, multiline, keyboardType, hint, onSave }: TextSheetProps) {
  const styles = useStyles();
  const [text, setText] = useState(initial);
  return (
    <>
      <Field
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        accessibilityLabel={title}
        autoFocus
        multiline={multiline}
        keyboardType={keyboardType}
        style={multiline ? styles.multiline : null}
        onSubmitEditing={multiline ? undefined : () => onSave(text.trim())}
      />
      {hint ? <Txt style={styles.hint}>{hint}</Txt> : null}
      <PrimaryButton label="Save" onPress={() => onSave(text.trim())} style={{ marginTop: Spacing.lg }} />
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    fill: { flex: 1 },
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { backgroundColor: 'rgba(11,8,24,0.45)' },
    hidden: { opacity: 0 },
    place: { maxHeight: '88%', width: '100%', maxWidth: 640, alignSelf: 'center' },
    panel: { flexShrink: 1, backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
    handle: { paddingHorizontal: Spacing.xl, paddingTop: 10, paddingBottom: Spacing.sm },
    grabber: { width: 38, height: 5, borderRadius: 3, backgroundColor: c.track, alignSelf: 'center', marginBottom: Spacing.sm },
    header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 36 },
    title: { fontSize: 20, fontWeight: '700' },
    body: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.md },
    option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 54, marginHorizontal: -Spacing.md, paddingHorizontal: Spacing.md, borderRadius: 16, backgroundColor: `${c.card}00` },
    optionText: { flex: 1, fontSize: 16, fontWeight: '600' },
    multiline: { minHeight: 110, textAlignVertical: 'top' },
    hint: { fontSize: 13.5, lineHeight: 19, color: c.textSecondary, marginTop: Spacing.sm },
  }),
);
