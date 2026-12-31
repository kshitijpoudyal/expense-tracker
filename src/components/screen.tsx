import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormScroll, KeyboardSpace } from '@/components/keyboard';
import { ScopeSwitch } from '@/components/scope-switch';
import { Skeleton } from '@/components/skeleton';
import { Tap } from '@/components/tap';
import { Icon, SwapText } from '@/components/text';
import { Segmented } from '@/components/ui';
import { Spacing, TAB_BAR } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import type { IconName } from '@/data/types';
import { APPEAR, BLEND, VANISH } from '@/lib/motion';
import { makeStyles } from '@/lib/theme';

type ScreenAction = { icon: IconName; label: string; onPress: () => void; disabled?: boolean; spinning?: boolean };

type HeaderProps<T extends string> = {
  title: string;
  /** A screen opened from another one. It gets a back arrow, and no scope switch unless `scoped` is set. */
  back?: boolean;
  action?: ScreenAction;
  tabs?: readonly T[];
  activeTab?: T;
  onTab?: (tab: T) => void;
  /** Shows the Me / Partner / Together switch. On by default for the main tabs. */
  scoped?: boolean;
};

/** How much room a screen leaves at the bottom, so its last row clears the floating tab bar. */
export function useBottomSpace(back?: boolean) {
  const insets = useSafeAreaInsets();
  return back ? insets.bottom + Spacing.xxl : tabBarBottom(insets.bottom) + TAB_BAR.height + Spacing.xl;
}

export const tabBarBottom = (inset: number) => Math.max(inset - 8, TAB_BAR.inset);

export function ScreenHeader<T extends string>({ title, back, action, tabs, activeTab, onTab, scoped }: HeaderProps<T>) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={{ paddingTop: insets.top + Spacing.sm }}>
      <View style={styles.titleRow}>
        {back ? (
          <Tap style={styles.iconButton} accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
            <Icon name="arrow-back" size={24} />
          </Tap>
        ) : null}
        <SwapText containerStyle={styles.titleBox} accessibilityRole="header" numberOfLines={1} style={back ? styles.titleSmall : styles.title}>
          {title}
        </SwapText>
        {action ? (
          <Tap style={styles.iconButton} accessibilityLabel={action.label} onPress={action.onPress} disabled={action.disabled}>
            <Spin on={Boolean(action.spinning)}>
              <Icon name={action.icon} size={24} />
            </Spin>
          </Tap>
        ) : null}
      </View>
      {tabs && activeTab && onTab ? (
        <View style={styles.tabs}>
          <Segmented options={tabs} value={activeTab} onChange={onTab} />
        </View>
      ) : null}
      <LayoutAnimationConfig skipEntering>{(scoped ?? !back) ? <ScopeSwitch /> : null}</LayoutAnimationConfig>
    </View>
  );
}

const SPIN = { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } };

function Spin({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <Animated.View
      style={{ animationName: on ? SPIN : 'none', animationDuration: 900, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }}>
      {children}
    </Animated.View>
  );
}

/** Fades from placeholders to the real content once it has loaded. */
export function Loaded({ children, style }: { children: ReactNode; style?: { flex: 1 } }) {
  const { status } = useFinance();
  const loading = status === 'loading';
  return (
    <LayoutAnimationConfig skipEntering>
      <Animated.View key={loading ? 'loading' : 'ready'} entering={APPEAR} exiting={VANISH} style={style}>
        {/* What is already there when the content appears comes in with it, not row by row. */}
        <LayoutAnimationConfig skipEntering>{loading ? <Skeleton /> : children}</LayoutAnimationConfig>
      </Animated.View>
    </LayoutAnimationConfig>
  );
}

/** A scrolling screen with its title at the top. */
export function Screen<T extends string>({ children, ...header }: HeaderProps<T> & { children: ReactNode }) {
  const styles = useStyles();
  const bottom = useBottomSpace(header.back);
  return (
    <Animated.View style={[styles.root, BLEND]}>
      <KeyboardSpace style={{ flex: 1 }}>
        <FormScroll contentContainerStyle={[styles.content, { paddingBottom: bottom }]}>
          <ScreenHeader {...header} />
          <Loaded>{children}</Loaded>
        </FormScroll>
      </KeyboardSpace>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    // Wide screens keep a readable column instead of stretching every row.
    content: { width: '100%', maxWidth: 640, alignSelf: 'center' },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, paddingHorizontal: Spacing.lg, minHeight: 52 },
    iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginHorizontal: -Spacing.sm },
    titleBox: { flex: 1, paddingHorizontal: Spacing.sm },
    title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
    titleSmall: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
    tabs: { marginHorizontal: Spacing.lg, marginTop: Spacing.sm, marginBottom: Spacing.md },
  }),
);
