import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SwapText } from '@/components/text';
import { Card, Link } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { BLEND, REFLOW } from '@/lib/motion';
import { makeStyles } from '@/lib/theme';

/** The frame around signing in and resetting a password: a title, a card with the form, and one link below. */
export function AuthShell({ title, tagline, link, onLink, children }: { title: string; tagline: string; link: string; onLink: () => void; children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View style={[styles.root, BLEND]}>
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xxl * 2, paddingBottom: insets.bottom + Spacing.xxl }]}>
          <View style={styles.heading}>
            <SwapText accessibilityRole="header" style={styles.title}>
              {title}
            </SwapText>
            <SwapText style={styles.tagline}>{tagline}</SwapText>
          </View>
          <Card style={styles.card}>{children}</Card>
          <Animated.View layout={REFLOW} style={styles.link}>
            <Link label={link} onPress={onLink} style={{ alignSelf: 'stretch' }} />
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
    heading: { paddingHorizontal: Spacing.xl + 4, marginBottom: Spacing.xl, gap: Spacing.xs },
    title: { fontSize: 36, fontWeight: '700', letterSpacing: -1.2, color: c.accent },
    tagline: { fontSize: 16, lineHeight: 23, color: c.textSecondary },
    card: { padding: Spacing.xl, gap: Spacing.md },
    link: { alignItems: 'center', marginTop: Spacing.xl },
  }),
);
