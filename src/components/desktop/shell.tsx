import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { css, Press, Tip, useRoom } from '@/components/desktop/kit';
import { Icon, Txt } from '@/components/text';
import type { IconName } from '@/data/types';
import { useAdmin } from '@/lib/admin';
import { BLEND, CSS_EASE, DURATION } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';
import { transition } from '@/lib/view-transition';

type RailLink = { label: string; icon: IconName; href: Href & string; also?: string; gap?: boolean };
const LINKS: RailLink[] = [
  { label: 'Home', icon: 'home-outline', href: '/' },
  { label: 'Transactions', icon: 'list-outline', href: '/transactions', also: '/transaction/' },
  { label: 'Spending', icon: 'pie-chart-outline', href: '/spending', also: '/category/' },
  { label: 'Recurring', icon: 'repeat-outline', href: '/recurring' },
  { label: 'Budget', icon: 'wallet-outline', href: '/budget' },
  { label: 'Net worth', icon: 'stats-chart-outline', href: '/net-worth' },
  { label: 'Categories', icon: 'pricetags-outline', href: '/categories', gap: true },
  { label: 'Rules', icon: 'flash-outline', href: '/rules' },
  { label: 'Settings', icon: 'settings-outline', href: '/settings', gap: true },
];
const ADMIN: RailLink = { label: 'Admin', icon: 'pulse-outline', href: '/admin' };
const LINK = 44;
const PITCH = 48;
const BREAK = 28;

/** Opens another screen of the desktop layout. `carry` names what moves along with you. */
export function useGo() {
  const router = useRouter();
  return (href: Href, carry?: [string, string][]) => transition('page', () => router.navigate(href), { opens: true, carry });
}

/**
 * The frame around every desktop screen: a rail in the scheme's color, and the screen on a sheet beside it.
 * The screens stay in the same place in the tree when the rail comes and goes, so resizing the window
 * doesn't start them over.
 */
export function DesktopShell({ on, children }: { on: boolean; children: ReactNode }) {
  const styles = useStyles();
  const { c, dark } = useTheme();
  // The accent is a pale tint in dark mode, too bright for so large a surface.
  const field = dark ? c.soft : c.accent;
  const onField = dark ? c.ink : c.onAccent;

  useEffect(() => {
    const { style } = document.documentElement;
    const colors = { accent: c.accent, card: c.card, track: c.track, 'on-rail': onField };
    for (const [name, value] of Object.entries(colors)) style.setProperty(`--km-${name}`, value);
    style.colorScheme = dark ? 'dark' : 'light';
  }, [c, dark, onField]);

  return (
    <Animated.View style={[styles.root, on ? { backgroundColor: field } : null, BLEND]}>
      {on ? <Rail color={onField} field={field} /> : null}
      <View key="screens" style={[styles.screens, on && styles.sheet, on && css('km-sheet km-desktop')]}>
        {children}
      </View>
    </Animated.View>
  );
}

function Rail({ color, field }: { color: string; field: string }) {
  const styles = useStyles();
  const { c, dark } = useTheme();
  const { roomy } = useRoom();
  const reduced = useReducedMotion();
  const path = usePathname();
  const go = useGo();
  const links = useAdmin() ? [...LINKS, ADMIN] : LINKS;
  const active = links.findIndex((l) => l.href === path || (l.also && path.startsWith(l.also)));
  const topOf = (index: number) => index * PITCH + links.slice(0, index + 1).filter((l) => l.gap).length * BREAK;

  return (
    <View role="navigation" aria-label="Main" style={[styles.rail, { width: roomy ? 220 : 76 }, css('km-rail')]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: field }, BLEND]} />
      <ScrollView showsVerticalScrollIndicator={false} style={{ overflow: roomy ? undefined : 'visible' }} contentContainerStyle={{ paddingVertical: 28 }}>
        {roomy ? (
          <Txt numberOfLines={1} style={[styles.word, { color }]}>
            Kay Money
          </Txt>
        ) : null}
        <View style={{ height: topOf(links.length - 1) + LINK }}>
          {active >= 0 ? (
            <Animated.View
              style={[
                styles.pill,
                {
                  backgroundColor: c.card,
                  transform: [{ translateY: topOf(active) }],
                  transitionProperty: ['transform', 'backgroundColor'],
                  transitionDuration: [reduced ? 0 : DURATION.move, DURATION.blend],
                  transitionTimingFunction: CSS_EASE.inOut,
                },
              ]}
            />
          ) : null}
          {links.map((link, i) => {
            const current = i === active;
            const ink = current ? (dark ? c.ink : c.accent) : color;
            // A real link, so it can be opened in a new tab.
            const anchor = { href: link.href, 'aria-current': current ? 'page' : undefined } as object;
            return (
              <Tip key={link.label} text={link.label} side="right" off={roomy} style={[styles.place, { top: topOf(i) }]}>
                <Press
                  {...anchor}
                  feel="button"
                  accessibilityRole="link"
                  accessibilityLabel={link.label}
                  hover={current ? 'transparent' : `${color}1F`}
                  rest="transparent"
                  onPress={(e: GestureResponderEvent) => {
                    const click = e.nativeEvent as unknown as MouseEvent;
                    if (click.metaKey || click.ctrlKey || click.shiftKey) return;
                    e.preventDefault();
                    if (!current) go(link.href);
                  }}
                  style={[styles.link, { paddingHorizontal: roomy ? 14 : 12 }]}>
                  <Icon name={link.icon} size={21} color={ink} />
                  {roomy ? <Txt style={{ fontSize: 15, fontWeight: '600', color: ink }}>{link.label}</Txt> : null}
                </Press>
              </Tip>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, flexDirection: 'row', backgroundColor: c.background },
    screens: { flex: 1, minWidth: 0 },
    sheet: { marginVertical: 10, borderTopLeftRadius: 28, borderBottomLeftRadius: 28, overflow: 'hidden' },
    rail: { paddingLeft: 16, paddingRight: 12, zIndex: 2 },
    word: { fontSize: 19, fontWeight: '700', letterSpacing: -0.4, paddingHorizontal: 14, paddingBottom: 26 },
    pill: { position: 'absolute', left: 0, right: 0, top: 0, height: LINK, borderRadius: LINK / 2 },
    place: { position: 'absolute', left: 0, right: 0 },
    link: { height: LINK, borderRadius: LINK / 2, flexDirection: 'row', alignItems: 'center', gap: 12 },
  }),
);
