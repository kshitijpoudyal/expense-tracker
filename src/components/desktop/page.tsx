import { useEffect, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { GAP, RoundButton, useRoom } from '@/components/desktop/kit';
import { SwapText } from '@/components/text';
import { Segmented } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import type { Scope } from '@/data/types';
import { timeAgo } from '@/lib/format';
import { APPEAR, BLEND } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';
import { arrived } from '@/lib/view-transition';

const SCOPES: Scope[] = ['me', 'partner', 'together'];

/**
 * A desktop screen: its title, whose money it shows, and the content. The content scrolls as one page
 * unless `fixed` is set, for screens whose parts scroll by themselves. `side` is a panel that covers the
 * page in a narrow window, so it sits outside what scrolls.
 */
export function Page({ title, scoped = true, fixed, side, children }: { title: string; scoped?: boolean; fixed?: boolean; side?: ReactNode; children: ReactNode }) {
  const styles = useStyles();
  const { roomy } = useRoom();
  const { busy, household, lastSynced, refresh, setScope, status, syncing } = useFinance();
  useEffect(arrived, []);

  // Beside the content when there is room, over it when there isn't.
  const body = side && roomy ? (
    <View style={[styles.split, fixed && { flex: 1, minHeight: 0 }]}>
      <View style={[{ flex: 1, minWidth: 0 }, fixed && { minHeight: 0 }]}>{children}</View>
      {side}
    </View>
  ) : (
    children
  );
  const content = status === 'loading' ? <Placeholder /> : body;
  return (
    <Animated.View role="main" style={[styles.root, BLEND]}>
      <View style={styles.top}>
        <SwapText role="heading" aria-level={1} numberOfLines={1} containerStyle={{ flex: 1, minWidth: 0 }} style={styles.title}>
          {title}
        </SwapText>
        {scoped && household.partner ? (
          <Animated.View entering={APPEAR} style={{ width: 290 }}>
            <Segmented options={SCOPES} value={household.scope} onChange={setScope} labels={{ me: 'Me', partner: household.partner.name.split(' ')[0], together: 'Together' }} />
          </Animated.View>
        ) : null}
        {status === 'sample' || status === 'empty' ? null : (
          <RoundButton icon="sync-outline" label={syncing ? 'Syncing…' : lastSynced ? `Synced ${timeAgo(lastSynced)}` : 'Sync now'} onPress={refresh} spinning={syncing} disabled={busy || syncing} />
        )}
      </View>
      {fixed ? (
        <View style={[styles.wide, styles.fixed]}>{content}</View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.wide, styles.scroll]}>
          {content}
        </ScrollView>
      )}
      {side && !roomy ? side : null}
    </Animated.View>
  );
}

const PULSE = { from: { opacity: 1 }, to: { opacity: 0.55 } };

/** Shapes in the places the content will take, shown while it loads. */
function Placeholder() {
  const { c } = useTheme();
  const block = (flex: number, height: number) => <View style={{ flex, height, borderRadius: Radius.lg, backgroundColor: c.track }} />;
  return (
    <Animated.View
      accessible
      accessibilityLabel="Loading"
      style={{ gap: GAP, animationName: PULSE, animationDuration: 800, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out' }}>
      <View style={{ flexDirection: 'row', gap: GAP }}>
        {block(8, 430)}
        {block(4, 430)}
      </View>
      <View style={{ flexDirection: 'row', gap: GAP }}>
        {block(7, 300)}
        {block(5, 300)}
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 32, paddingTop: 22, paddingBottom: 16, minHeight: 84, zIndex: 2 },
    title: { fontSize: 28, lineHeight: 35, fontWeight: '700', letterSpacing: -0.8 },
    wide: { width: '100%', maxWidth: 1544, alignSelf: 'center', paddingHorizontal: 32 },
    scroll: { paddingTop: 2, paddingBottom: 32 },
    fixed: { flex: 1, minHeight: 0, paddingTop: 2 },
    split: { flexDirection: 'row', gap: GAP },
  }),
);
