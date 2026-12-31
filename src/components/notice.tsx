import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '@/components/tap';
import { Txt } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { BLEND, NOTICE_IN, NOTICE_OUT, REFLOW } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

/** A short message at the top of the screen: what a sync brought in, or a change that couldn't be saved. */
export function NoticeHost() {
  const styles = useStyles();
  const { c } = useTheme();
  const { notice, dismissNotice } = useFinance();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!notice) return;
    if (process.env.EXPO_OS === 'ios') AccessibilityInfo.announceForAccessibility(notice.text);
    // One with something to press stays long enough to reach it.
    const timer = setTimeout(dismissNotice, notice.retry ? 9000 : 4000);
    return () => clearTimeout(timer);
    // A new notice restarts the clock; `dismissNotice` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice]);

  if (!notice) return null;
  return (
    <Animated.View key={notice.id} entering={NOTICE_IN} exiting={NOTICE_OUT} layout={REFLOW} style={[styles.place, { top: insets.top + Spacing.sm }]}>
      <Animated.View style={[styles.box, BLEND]}>
        <Tap onPress={dismissNotice} accessibilityHint="Closes this message" style={styles.message}>
          <Txt accessibilityLiveRegion="polite" style={{ fontSize: 14.5, fontWeight: '600', color: c.background }}>
            {notice.text}
          </Txt>
        </Tap>
        {notice.retry ? (
          <Tap
            style={styles.retry}
            onPress={() => {
              dismissNotice();
              notice.retry?.();
            }}>
            <Txt style={{ fontSize: 14.5, fontWeight: '700', color: c.background, textDecorationLine: 'underline' }}>Try again</Txt>
          </Tap>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    place: { position: 'absolute', left: Spacing.md, right: Spacing.md, alignItems: 'center', pointerEvents: 'box-none' },
    box: { width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', backgroundColor: c.ink, borderRadius: 18, boxShadow: '0 8px 24px rgba(20,14,50,0.25)' },
    message: { flex: 1, minHeight: 48, justifyContent: 'center', paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
    retry: { minHeight: 48, justifyContent: 'center', paddingHorizontal: Spacing.lg },
  }),
);
