import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarBottom } from '@/components/screen';
import { Tap } from '@/components/tap';
import { Txt } from '@/components/text';
import { SwapIcon } from '@/components/ui';
import { TAB_BAR } from '@/constants/theme';
import type { IconName } from '@/data/types';
import { tick } from '@/lib/haptics';
import { BLEND, CSS_EASE, DURATION } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

export const TABS: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'home-outline', iconActive: 'home' },
  { name: 'recurring', title: 'Recurring', icon: 'repeat-outline', iconActive: 'repeat' },
  { name: 'spending', title: 'Spending', icon: 'pie-chart-outline', iconActive: 'pie-chart' },
  { name: 'transactions', title: 'Transactions', icon: 'list-outline', iconActive: 'list' },
  { name: 'more', title: 'More', icon: 'grid-outline', iconActive: 'grid' },
];

/** The floating bar at the bottom. The highlight slides to the tab you open. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const styles = useStyles();
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const step = (width - 12) / TABS.length;
  const active = TABS.findIndex((t) => t.name === state.routes[state.index].name);

  return (
    <View pointerEvents="box-none" style={[styles.place, { bottom: tabBarBottom(insets.bottom) }]}>
      <Animated.View accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[styles.bar, BLEND]}>
        {width > 0 ? (
          <Animated.View
            style={[
              styles.highlight,
              {
                width: step - 6,
                transform: [{ translateX: active * step + 3 }],
                transitionProperty: ['transform', 'backgroundColor'],
                transitionDuration: [reduced ? 0 : DURATION.move, DURATION.blend],
                transitionTimingFunction: CSS_EASE.inOut,
              },
            ]}
          />
        ) : null}
        {TABS.map((t, i) => {
          const focused = i === active;
          const route = state.routes.find((r) => r.name === t.name);
          if (!route) return null;
          return (
            <Tap
              key={t.name}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={t.title}
              style={styles.tab}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (focused || event.defaultPrevented) return;
                tick();
                navigation.navigate(route.name, route.params);
              }}>
              <SwapIcon name={focused ? t.iconActive : t.icon} size={22} color={focused ? c.accent : c.textSecondary} />
              <Txt numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.label, { color: focused ? c.accent : c.textSecondary }]}>
                {t.title}
              </Txt>
            </Tap>
          );
        })}
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    place: { position: 'absolute', left: TAB_BAR.inset, right: TAB_BAR.inset, alignItems: 'center' },
    bar: {
      width: '100%',
      maxWidth: 480,
      height: TAB_BAR.height,
      borderRadius: TAB_BAR.height / 2,
      paddingHorizontal: 6,
      flexDirection: 'row',
      backgroundColor: c.card,
      boxShadow: '0 6px 24px rgba(20,14,50,0.18)',
    },
    highlight: { position: 'absolute', left: 6, top: 7, bottom: 7, borderRadius: 26, backgroundColor: c.soft },
    tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
    label: { fontSize: 10.5, fontWeight: '600', letterSpacing: -0.2 },
  }),
);
