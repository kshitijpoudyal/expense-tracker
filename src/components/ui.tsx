import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Tap } from '@/components/tap';
import { Icon, Roll, SwapText, Txt } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import type { IconName } from '@/data/types';
import { bump, tick } from '@/lib/haptics';
import { APPEAR, BLEND, CSS_EASE, DURATION, REFLOW, ROW_IN, VANISH } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <Animated.View layout={REFLOW} style={[styles.card, style, BLEND]}>
      {children}
    </Animated.View>
  );
}

export function SectionLabel({ children, action, onAction }: { children: string; action?: string; onAction?: () => void }) {
  const styles = useStyles();
  return (
    <Animated.View layout={REFLOW} style={styles.sectionRow}>
      <Txt accessibilityRole="header" style={styles.sectionLabel}>
        {children}
      </Txt>
      {action ? <Link label={action} onPress={onAction} disabled={!onAction} /> : null}
    </Animated.View>
  );
}

/** A tappable word or two. Its wording cross-fades, so "Remove" can become "Tap again". */
export function Link({ label, onPress, disabled, count, tone = 'accent', style }: { label: string; onPress?: () => void; disabled?: boolean; count?: string; tone?: 'accent' | 'warning'; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} disabled={disabled} count={count} hitSlop={12} style={style}>
      <SwapText style={{ fontSize: 14.5, fontWeight: '600', textAlign: 'center', color: c[tone] }}>{label}</SwapText>
    </Tap>
  );
}

export function Divider() {
  const styles = useStyles();
  return <Animated.View style={[styles.divider, BLEND]} />;
}

export function Avatar({ label, color, size = 44 }: { label: string; color: string; size?: number }) {
  const styles = useStyles();
  const { tone } = useTheme();
  return (
    <Animated.View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: `${tone(color)}2E` }, BLEND]}>
      <Txt allowFontScaling={false} style={{ fontSize: size * 0.4, fontWeight: '700' }}>
        {label.trim().charAt(0).toUpperCase()}
      </Txt>
    </Animated.View>
  );
}

/** An icon in a tinted circle. The icon cross-fades and the tint blends when either changes. */
export function IconBadge({ name, size = 44, color, tint }: { name: IconName; size?: number; color?: string; tint?: string }) {
  const styles = useStyles();
  const { c, tone } = useTheme();
  return (
    <Animated.View
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: tint ? `${tone(tint)}2E` : c.soft }, BLEND]}>
      <SwapIcon name={name} size={size * 0.48} color={color} />
    </Animated.View>
  );
}

export function SwapIcon({ name, size, color }: { name: IconName; size?: number; color?: string }) {
  return (
    <SwapBox id={name}>
      <Icon name={name} size={size} color={color} />
    </SwapBox>
  );
}

function SwapBox({ id, children }: { id: string; children: ReactNode }) {
  // Nothing should fade in when the badge itself first appears.
  const [first] = useState(id);
  const [changed, setChanged] = useState(false);
  if (!changed && id !== first) setChanged(true);
  return (
    <Animated.View key={id} entering={changed ? APPEAR : undefined} exiting={VANISH}>
      {children}
    </Animated.View>
  );
}

export function Row({
  left,
  title,
  subtitle,
  right,
  onPress,
  subtitleLines = 1,
}: {
  left?: ReactNode;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  subtitleLines?: number;
}) {
  const styles = useStyles();
  const body = (
    <>
      {left}
      <View style={styles.rowText}>
        <SwapText style={styles.rowTitle} numberOfLines={1}>
          {title}
        </SwapText>
        {subtitle ? (
          <Animated.View entering={APPEAR} exiting={VANISH}>
            <SwapText style={styles.rowSubtitle} numberOfLines={subtitleLines}>
              {subtitle}
            </SwapText>
          </Animated.View>
        ) : null}
      </View>
      {right}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Tap feel="row" onPress={onPress} style={styles.row}>
      {body}
    </Tap>
  );
}

/** Points right for a row that opens a screen. With `open`, points down and turns over when it opens. */
export function Chevron({ open }: { open?: boolean }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  if (open === undefined) return <Icon name="chevron-forward" size={18} color={c.textSecondary} />;
  return (
    <Animated.View
      style={{
        transform: [{ rotate: open ? '180deg' : '0deg' }],
        transitionProperty: 'transform',
        transitionDuration: reduced ? 0 : DURATION.move,
        transitionTimingFunction: CSS_EASE.inOut,
      }}>
      <Icon name="chevron-down" size={18} color={c.textSecondary} />
    </Animated.View>
  );
}

/** Rows that unfold under another row. Everything below slides to make room. */
export function Unfold({ open, children }: { open: boolean; children: ReactNode }) {
  if (!open) return null;
  return (
    <Animated.View entering={ROW_IN} exiting={VANISH} layout={REFLOW}>
      {children}
    </Animated.View>
  );
}

/** Two things side by side at the end of a row, such as an amount and an arrow. */
export function Trailing({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>{children}</View>;
}

export function EmptyRow({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Animated.View entering={APPEAR} exiting={VANISH}>
      <Txt style={styles.empty}>{children}</Txt>
    </Animated.View>
  );
}

export function Amount({ children, tone, style }: { children: string; tone?: 'positive' | 'muted'; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  return (
    <Roll style={[{ fontSize: 16, fontWeight: '700', color: tone === 'positive' ? c.positive : tone === 'muted' ? c.textSecondary : c.ink }, style]}>{children}</Roll>
  );
}

/** Starts empty and fills once the screen is showing, then follows every change. */
export function ProgressBar({ value, color, height = 8, clear }: { value: number; color?: string; height?: number; /** Leaves out the empty part, for bars compared with each other. */ clear?: boolean }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const target = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: clear ? `${c.track}00` : c.track, overflow: 'hidden' }, BLEND]}>
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          height,
          borderRadius: height / 2,
          width: `${(ready || reduced ? target : 0) * 100}%`,
          backgroundColor: color ?? c.accent,
          transitionProperty: ['width', 'backgroundColor'],
          transitionDuration: [reduced ? 0 : DURATION.number, DURATION.small],
          transitionTimingFunction: CSS_EASE.out,
        }}
      />
    </Animated.View>
  );
}

export function TrendPill({ value, tone = 'positive', down }: { value: string; tone?: 'positive' | 'warning'; down?: boolean }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <View style={[styles.trend, { backgroundColor: `${c[tone]}22` }]}>
      <Icon name={down ? 'arrow-down' : 'arrow-up'} size={13} color={c[tone]} />
      <Txt style={{ fontSize: 13, fontWeight: '600', color: c[tone] }}>{value}</Txt>
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled, count, style }: { label: string; onPress?: () => void; disabled?: boolean; count?: string; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} disabled={disabled} count={count} style={[styles.button, style]}>
      <SwapText style={{ color: c.onAccent, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{label}</SwapText>
    </Tap>
  );
}

/** The second choice next to a `PrimaryButton`. */
export function QuietButton({ label, onPress, count }: { label: string; onPress?: () => void; count?: string }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} count={count} style={[styles.button, { backgroundColor: c.soft }]}>
      <Txt style={{ color: c.accent, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{label}</Txt>
    </Tap>
  );
}

/** A row of choices with a thumb that slides to the chosen one. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  labels,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labels?: Partial<Record<T, string>>;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const step = (width - 8) / options.length;
  const index = Math.max(options.indexOf(value), 0);
  return (
    <Animated.View accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[styles.segmented, BLEND]}>
      {width > 0 ? (
        <Animated.View
          style={[
            styles.thumb,
            {
              width: step,
              transform: [{ translateX: index * step }],
              transitionProperty: ['transform', 'backgroundColor'],
              transitionDuration: [reduced ? 0 : DURATION.small, DURATION.blend],
              transitionTimingFunction: CSS_EASE.inOut,
            },
          ]}
        />
      ) : null}
      {options.map((o) => (
        <Tap
          key={o}
          accessibilityRole="tab"
          accessibilityState={{ selected: o === value }}
          onPress={() => {
            if (o === value) return;
            tick();
            onChange(o);
          }}
          style={styles.segment}>
          <Txt numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 14.5, fontWeight: '600', color: o === value ? c.ink : c.textSecondary }}>
            {labels?.[o] ?? o}
          </Txt>
        </Tap>
      ))}
    </Animated.View>
  );
}

/** A choice that fills with the scheme's color when it is picked. */
export function Chip({ label, active, onPress, onCard = true }: { label: string; active: boolean; onPress: () => void; onCard?: boolean }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <Tap
      accessibilityState={{ selected: active }}
      onPress={() => {
        if (!active) tick();
        onPress();
      }}
      style={[styles.chip, { backgroundColor: active ? c.accent : onCard ? c.background : c.card }]}>
      <Txt style={{ fontSize: 14, fontWeight: '600', color: active ? c.onAccent : c.textSecondary }}>{label}</Txt>
    </Tap>
  );
}

/** A line of text you can switch on or off. */
export function Check({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <Tap
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={() => {
        tick();
        onChange(!on);
      }}
      style={styles.check}>
      <SwapIcon name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? c.accent : c.textSecondary} />
      <Txt style={{ flex: 1, fontSize: 15 }}>{label}</Txt>
    </Tap>
  );
}

/** An on/off switch. The knob slides, the track fills, and the phone gives a light bump. */
export function Toggle({ value, onValueChange, label }: { value: boolean; onValueChange: (v: boolean) => void; label: string }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  return (
    <Tap
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={10}
      onPress={() => {
        bump();
        onValueChange(!value);
      }}
      style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: value ? c.accent : c.track }}>
      <Animated.View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: '#FFFFFF',
          boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
          transform: [{ translateX: value ? 20 : 0 }],
          transitionProperty: 'transform',
          transitionDuration: reduced ? 0 : DURATION.small,
          transitionTimingFunction: CSS_EASE.inOut,
        }}
      />
    </Tap>
  );
}

/** Text that explains an error or a result, fading in and out where it stands. */
export function Message({ children, tone = 'warning', style }: { children: string | null; tone?: 'warning' | 'positive'; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  if (!children) return null;
  return (
    <Animated.View entering={APPEAR} exiting={VANISH} layout={REFLOW} accessibilityLiveRegion="polite" style={style}>
      <Txt style={{ fontSize: 14, lineHeight: 20, color: c[tone] }}>{children}</Txt>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { backgroundColor: c.card, borderRadius: Radius.lg, marginHorizontal: Spacing.lg, overflow: 'hidden' },
    sectionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: Spacing.xl,
      marginTop: Spacing.xxl,
      marginBottom: Spacing.md,
    },
    sectionLabel: { fontSize: 17, fontWeight: '700' },
    divider: { height: 1, marginLeft: Spacing.lg + 44 + Spacing.md, marginRight: Spacing.lg, backgroundColor: c.border },
    avatar: { alignItems: 'center', justifyContent: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 12, minHeight: 66, backgroundColor: `${c.card}00` },
    rowText: { flex: 1 },
    rowTitle: { fontSize: 16, fontWeight: '600' },
    rowSubtitle: { fontSize: 13.5, color: c.textSecondary, marginTop: 2 },
    empty: { fontSize: 14.5, lineHeight: 21, color: c.textSecondary, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.xl },
    trend: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill },
    button: { backgroundColor: c.accent, borderRadius: Radius.pill, minHeight: 54, paddingHorizontal: Spacing.xl, justifyContent: 'center' },
    segmented: { flexDirection: 'row', backgroundColor: c.track, borderRadius: 22, padding: 4 },
    thumb: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 18, backgroundColor: c.card },
    segment: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    chip: { paddingHorizontal: 15, minHeight: 38, justifyContent: 'center', borderRadius: Radius.pill },
    check: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm, minHeight: 44 },
  }),
);
