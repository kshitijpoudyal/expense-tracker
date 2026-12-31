import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Reveal } from '@/components/reveal';
import { SortingDemo } from '@/components/sorting-demo';
import { Tap } from '@/components/tap';
import { Icon, Txt } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { APPEAR, BLEND, REFLOW, VANISH } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

/** From this width the introduction and the form sit side by side. */
const WIDE = 900;
export const useWide = () => useWindowDimensions().width >= WIDE;

/**
 * Everything you see before signing in: what the app does on a field of the scheme's color, and a panel
 * with the form. On a phone the demo makes room for the form while `form` is on; `onBack` adds a back arrow.
 */
export function WelcomeFrame({ form, onBack, children }: { form: boolean; onBack?: () => void; children: ReactNode }) {
  const styles = useStyles();
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const wide = useWide();
  // The accent is a pale tint in dark mode, too bright to fill a screen with.
  const field = dark ? c.soft : c.accent;
  const onField = dark ? c.ink : c.onAccent;

  const back = onBack ? (
    <Animated.View entering={APPEAR} exiting={VANISH}>
      <Tap hitSlop={12} onPress={onBack} accessibilityLabel="Back">
        <Icon name="arrow-back" size={24} color={wide ? c.ink : onField} />
      </Tap>
    </Animated.View>
  ) : null;

  const words = (
    <View style={{ gap: Spacing.md }}>
      <Txt accessibilityRole="header" style={[wide ? styles.headlineWide : styles.headline, { color: onField }]}>
        Every charge, already sorted
      </Txt>
      <Txt style={[styles.pitch, { color: onField }]}>Kay Money files your bank transactions and shows what’s left to spend, for you alone or with a partner.</Txt>
    </View>
  );

  if (wide) {
    return (
      <Animated.View style={[styles.sides, BLEND]}>
        <StatusBar style="light" />
        <Animated.View style={[styles.side, { backgroundColor: field }, BLEND]}>
          <ScrollView contentContainerStyle={styles.sideContent}>
            <Txt style={[styles.wordmark, { color: onField }]}>Kay Money</Txt>
            <View style={styles.story}>
              {words}
              <View style={{ maxWidth: 420 }}>
                <SortingDemo />
              </View>
            </View>
          </ScrollView>
        </Animated.View>
        <ScrollView style={styles.side} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formSide}>
          <View style={styles.form}>
            {back ? <View style={{ alignSelf: 'flex-start', marginBottom: Spacing.xl }}>{back}</View> : null}
            {children}
          </View>
        </ScrollView>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.root, { backgroundColor: field }, BLEND]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={[styles.intro, { paddingTop: insets.top + Spacing.xl }]}>
            <View style={styles.bar}>
              {back}
              <Animated.View layout={REFLOW}>
                <Txt style={[styles.wordmark, { color: onField }]}>Kay Money</Txt>
              </Animated.View>
            </View>
            <View>
              {words}
              <Reveal open={!form}>
                <View style={{ paddingTop: Spacing.lg }}>
                  <SortingDemo rows={height < 700 ? 1 : height < 780 ? 2 : 3} />
                </View>
              </Reveal>
            </View>
          </View>
          <Animated.View style={[styles.panel, { paddingBottom: insets.bottom + Spacing.xl }, BLEND]}>
            <View style={styles.form}>{children}</View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1 },
    wordmark: { fontSize: 19, fontWeight: '700', letterSpacing: -0.4 },
    headline: { fontSize: 36, lineHeight: 41, fontWeight: '700', letterSpacing: -1.3 },
    headlineWide: { fontSize: 54, lineHeight: 58, fontWeight: '700', letterSpacing: -2.2, maxWidth: 520 },
    pitch: { fontSize: 16, lineHeight: 24, maxWidth: 460 },
    intro: { flexGrow: 1, justifyContent: 'space-between', gap: Spacing.xl, paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xl, width: '100%', maxWidth: 520, alignSelf: 'center' },
    bar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 28 },
    panel: { backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: Spacing.xl, paddingHorizontal: Spacing.xl },
    form: { width: '100%', maxWidth: 400, alignSelf: 'center' },
    sides: { flex: 1, flexDirection: 'row', backgroundColor: c.card },
    side: { flex: 1 },
    sideContent: { flexGrow: 1, padding: Spacing.xxl * 1.5, gap: Spacing.xxl },
    story: { flexGrow: 1, justifyContent: 'center', gap: Spacing.xxl },
    formSide: { flexGrow: 1, justifyContent: 'center', padding: Spacing.xxl },
  }),
);
