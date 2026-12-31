import { createContext, use, useEffect, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type GestureResponderEvent, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Tap } from '@/components/tap';
import { Icon, Roll, SwapText, Txt } from '@/components/text';
import { IconBadge, SwapIcon } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import type { IconName } from '@/data/types';
import { tick } from '@/lib/haptics';
import { APPEAR, BLEND, CSS_EASE, DURATION, REFLOW, VANISH } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

/** The pieces the desktop screens are made of, on top of the ones they share with the phone screens. */

export const GAP = 16;
/** Below this the rail shows only icons, cards take the full width and side panels slide over the page. */
const ROOMY = 1180;
/** From this width a table has room for its least important column. */
const SPACIOUS = 1340;

export function useRoom() {
  const { width } = useWindowDimensions();
  return { roomy: width > ROOMY, spacious: width > SPACIOUS };
}

/** A class from desktop.css, for what React Native styles can't express. */
export const css = (name: string) => ({ $$css: true, _: name }) as unknown as ViewStyle;

// ---------------------------------------------------------------------------------------------
// Layout

/** Cards side by side, as tall as each other. In a narrow window they stack. */
export function Columns({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { roomy } = useRoom();
  return <View style={[{ gap: GAP, flexDirection: roomy ? 'row' : 'column', alignItems: 'stretch' }, style]}>{children}</View>;
}

/** One of the `Columns`. The widths of a row are shared out by `span`. */
export function Column({ span, children, style }: { span: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { roomy } = useRoom();
  return <View style={[{ gap: GAP, minWidth: 0 }, roomy ? { flexGrow: span, flexShrink: 1, flexBasis: 0 } : null, style]}>{children}</View>;
}

/** `list` leaves less room at the sides, for rows that bring their own. */
export function Panel({ children, list, fill, label, style }: { children: ReactNode; list?: boolean; fill?: boolean; label?: string; style?: StyleProp<ViewStyle> }) {
  const styles = useKit();
  return (
    <Animated.View layout={REFLOW} role={label ? 'region' : undefined} aria-label={label} style={[styles.panel, list && styles.list, fill && { flex: 1 }, style, BLEND]}>
      {children}
    </Animated.View>
  );
}

export function Head({ title, children, list }: { title: string; children?: ReactNode; list?: boolean }) {
  const styles = useKit();
  return (
    <View style={[styles.head, list && { paddingHorizontal: 14, paddingBottom: 8 }]}>
      <SwapText role="heading" aria-level={2} style={styles.h2}>
        {title}
      </SwapText>
      {children}
    </View>
  );
}

export function Dim({ children, small, style, lines }: { children: ReactNode; small?: boolean; style?: StyleProp<TextStyle>; lines?: number }) {
  const styles = useKit();
  return (
    <Txt numberOfLines={lines} style={[styles.dim, small && styles.small, style]}>
      {children}
    </Txt>
  );
}

/** A line of figures: what it is on the left, how much on the right. */
export function Figure({ label, value, quiet, line, onPress }: { label: string; value: string; quiet?: boolean; line?: boolean; onPress?: () => void }) {
  const styles = useKit();
  const { c } = useTheme();
  const weight = quiet ? '500' : '600';
  const color = quiet ? c.textSecondary : c.ink;
  const body = (
    <>
      <Txt style={{ flex: 1, fontWeight: weight, color }}>{label}</Txt>
      <Roll style={{ fontSize: 15, fontWeight: weight, color }}>{value}</Roll>
    </>
  );
  const style = [styles.figure, { minHeight: quiet ? 36 : 48 }];
  return (
    <View style={line ? { borderTopWidth: 1, borderColor: c.border } : null}>
      {onPress ? (
        <Press onPress={onPress} style={[...style, { marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 12 }]}>
          {body}
        </Press>
      ) : (
        <View style={style}>{body}</View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Things to press

type PressProps = Omit<ComponentProps<typeof Tap>, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** Selected: tinted, and it stops answering to the pointer. */
  on?: boolean;
  hover?: string;
  rest?: string;
};

/** Anything that answers to the pointer before it is pressed: rows, tiles and round buttons. */
export function Press({ on, hover, rest, style, onHoverIn, onHoverOut, ...props }: PressProps) {
  const { c } = useTheme();
  const [over, setOver] = useState(false);
  return (
    <Tap
      feel="row"
      {...props}
      onHoverIn={(e) => {
        setOver(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setOver(false);
        onHoverOut?.(e);
      }}
      style={[style, { backgroundColor: on ? c.soft : over && !props.disabled ? (hover ?? c.background) : (rest ?? `${c.background}00`) }]}
    />
  );
}

export function RoundButton({ icon, label, onPress, disabled, spinning, plain }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; spinning?: boolean; plain?: boolean }) {
  const { c } = useTheme();
  return (
    <Tip text={label}>
      <Press feel="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} rest={plain ? undefined : c.card} hover={c.soft} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ animationName: spinning ? TURN : 'none', animationDuration: 900, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }}>
          <SwapIcon name={icon} size={21} />
        </Animated.View>
      </Press>
    </Tip>
  );
}
const TURN = { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } };

/** The desktop size of `PrimaryButton`. */
export function Button({ label, onPress, disabled, quiet, icon, style }: { label: string; onPress: () => void; disabled?: boolean; quiet?: boolean; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const styles = useKit();
  const { c } = useTheme();
  const color = quiet ? c.accent : c.onAccent;
  return (
    <Press feel="button" onPress={onPress} disabled={disabled} rest={quiet ? c.soft : c.accent} hover={quiet ? c.track : `${c.accent}E0`} style={[styles.button, style]}>
      {icon ? <Icon name={icon} size={18} color={color} /> : null}
      <SwapText style={{ fontSize: 15, fontWeight: '600', color }}>{label}</SwapText>
    </Press>
  );
}

/** A filter that is on or off. */
export function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press
      feel="button"
      aria-pressed={on}
      onPress={() => {
        tick();
        onPress();
      }}
      rest={on ? c.accent : c.card}
      hover={on ? c.accent : c.soft}
      style={{ minHeight: 40, paddingHorizontal: 15, borderRadius: 20, justifyContent: 'center' }}>
      <Txt style={{ fontSize: 14, fontWeight: '600', color: on ? c.onAccent : c.ink }}>{label}</Txt>
    </Press>
  );
}

/** Words that appear beside something while the pointer is on it. */
export function Tip({ text, children, side = 'below', align = 'center', off, style }: { text: string; children: ReactNode; side?: 'above' | 'below' | 'right'; align?: 'center' | 'end' | 'start'; off?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useKit();
  const reduced = useReducedMotion();
  const [over, setOver] = useState(false);
  const on = over && !off;
  const place: ViewStyle =
    side === 'right'
      ? { left: '100%', marginLeft: 12, top: 0, bottom: 0, justifyContent: 'center' }
      : {
          [side === 'above' ? 'bottom' : 'top']: '100%',
          [side === 'above' ? 'marginBottom' : 'marginTop']: 8,
          left: align === 'start' ? -6 : -200,
          right: align === 'end' ? -6 : -200,
          alignItems: align === 'center' ? 'center' : align === 'end' ? 'flex-end' : 'flex-start',
        };
  return (
    <View onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)} style={[style, { zIndex: on ? 5 : 0 }]}>
      {children}
      <Animated.View
        aria-hidden
        pointerEvents="none"
        style={[
          styles.tip,
          place,
          {
            opacity: on ? 1 : 0,
            transform: [{ translateY: on || reduced || side === 'right' ? 0 : side === 'above' ? 4 : -4 }],
            transitionProperty: ['opacity', 'transform'],
            transitionDuration: [DURATION.tab, DURATION.small],
            // A pointer that only passes over shouldn't raise it.
            transitionDelay: on ? 250 : 0,
            transitionTimingFunction: CSS_EASE.out,
          },
        ]}>
        <View style={styles.tipBox}>
          <Txt numberOfLines={1} style={styles.tipText}>
            {text}
          </Txt>
        </View>
      </Animated.View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Fields

/** The box around a field. Its border takes the scheme's color while you are in it. */
export function Box({ children, onCard = true, style }: { children: ReactNode; onCard?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useKit();
  const { c } = useTheme();
  const [inside, setInside] = useState(false);
  // Focus events reach a parent on the web, though React Native has no types for that.
  const watch = { onFocus: () => setInside(true), onBlur: () => setInside(false) } as object;
  return (
    <Animated.View {...watch} style={[styles.box, onCard ? null : styles.boxOnPage, { borderColor: inside ? c.accent : onCard ? c.border : c.card }, style, BLEND, { transitionDuration: DURATION.small }]}>
      {children}
    </Animated.View>
  );
}

/** A menu of choices. The browser's own, so it works with the keyboard and on tablets. */
export function Select<T extends string>({ label, value, options, onChange, onCard, style }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; onCard?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const text: CSSProperties = { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14, color: c.ink };
  return (
    <Box onCard={onCard} style={[{ paddingHorizontal: 0 }, style]}>
      <select className="km-select" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} style={text}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <View pointerEvents="none" style={{ position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center' }}>
        <Icon name="chevron-down" size={15} color={c.textSecondary} />
      </View>
    </Box>
  );
}

/** A slider. The part before the thumb fills with the scheme's color. */
export function Slider({ label, value, min, max, step, onChange, text }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void; text: string }) {
  const { c } = useTheme();
  const at = (Math.max(min, Math.min(max, value)) - min) / (max - min || 1);
  return (
    <View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 12, height: 8, borderRadius: 4, backgroundColor: c.track }}>
        {/* The thumb's middle never reaches the very ends of the track. */}
        <View style={{ height: 8, borderRadius: 4, backgroundColor: c.accent, width: `calc(12px + (100% - 24px) * ${at})` as `${number}%` }} />
      </View>
      <input className="km-slider" type="range" aria-label={label} aria-valuetext={text} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ position: 'relative' }} />
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Tables

export type Cell = { flex: number; end?: boolean };

/** The labels over a table's columns. */
export function TableHead({ cells }: { cells: (Cell & { label: string; hidden?: boolean })[] }) {
  return (
    <View role="row" style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingBottom: 10 }}>
      {cells.map((cell) => (
        <View key={cell.label} role="columnheader" aria-label={cell.label} style={{ flex: cell.flex, minWidth: 0 }}>
          {cell.hidden ? null : (
            <Dim lines={1} style={{ fontSize: 13, textAlign: cell.end ? 'right' : 'left' }}>
              {cell.label}
            </Dim>
          )}
        </View>
      ))}
    </View>
  );
}

export function TableCell({ flex, end, children }: Cell & { children?: ReactNode }) {
  return (
    <View role="cell" style={{ flex, minWidth: 0, justifyContent: 'center', alignItems: end ? 'flex-end' : 'stretch' }}>
      {children}
    </View>
  );
}

/** A picture, a name and a quieter line under it. */
export function Named({ left, name, note, size = 15 }: { left: ReactNode; name: string; note?: string; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1, minWidth: 0 }}>
      {left}
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <SwapText numberOfLines={1} style={{ fontSize: size, fontWeight: '600' }}>
          {name}
        </SwapText>
        {note ? (
          <SwapText numberOfLines={1} style={{ fontSize: 13.5, color: c.textSecondary }}>
            {note}
          </SwapText>
        ) : null}
      </View>
    </View>
  );
}

export function Badge({ icon, tint, size = 40 }: { icon: IconName; tint?: string; size?: number }) {
  return <IconBadge name={icon} tint={tint} size={size} />;
}

export function RowLine() {
  const { c } = useTheme();
  return <Animated.View style={[{ height: 1, marginHorizontal: 14, backgroundColor: c.border }, BLEND]} />;
}

// ---------------------------------------------------------------------------------------------
// The panel beside a list

const PanelContext = createContext<{ onClose?: () => void }>({});

/**
 * Details beside a list. With room for both it stays put while the list scrolls; in a narrow window it
 * slides in from the right when something is picked. `own` gives it its own scrolling.
 */
export function SidePanel({ open, onClose, label, children, own }: { open: boolean; onClose: () => void; label: string; children: ReactNode; own?: boolean }) {
  const styles = useKit();
  const { roomy } = useRoom();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    if (roomy || !open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  });

  const room = Math.max(340, Math.min(width * 0.27, 400));
  if (roomy) {
    return (
      <View role="complementary" aria-label={label} style={[{ width: room }, own ? { height: '100%' } : ({ position: 'sticky', top: 0, alignSelf: 'flex-start', maxHeight: height - 118 } as unknown as ViewStyle)]}>
        <PanelContext value={{}}>
          <Scroller style={styles.side}>{children}</Scroller>
        </PanelContext>
      </View>
    );
  }
  return (
    <Overlay>
      <Animated.View
        aria-hidden
        pointerEvents={open ? 'auto' : 'none'}
        onPointerDown={onClose}
        style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(11,8,24,0.32)', opacity: open ? 1 : 0, transitionProperty: 'opacity', transitionDuration: DURATION.sheet }}
      />
      <Animated.View
        role="complementary"
        aria-label={label}
        aria-hidden={!open}
        pointerEvents={open ? 'auto' : 'none'}
        style={[
          styles.drawer,
          { visibility: open ? 'visible' : 'hidden' } as object,
          {
            opacity: open || !reduced ? 1 : 0,
            transform: [{ translateX: open || reduced ? 0 : 430 }],
            transitionProperty: ['transform', 'opacity', 'visibility'] as never,
            transitionDuration: DURATION.sheet,
            transitionTimingFunction: CSS_EASE.out,
          },
        ]}>
        <PanelContext value={{ onClose }}>
          <Scroller style={[styles.side, { borderRadius: 0, flex: 1 }]}>{children}</Scroller>
        </PanelContext>
      </Animated.View>
    </Overlay>
  );
}

/** Scrolls what doesn't fit. React Native's own view, because the browser's would hide the panel's rounded corners. */
function Scroller({ children, style }: { children: ReactNode; style: StyleProp<ViewStyle> }) {
  return <Animated.View style={[style, { overflowY: 'auto', overflowX: 'hidden' } as object, BLEND]}>{children}</Animated.View>;
}

/** Covers the whole page, over whatever scrolls in it. */
function Overlay({ children }: { children: ReactNode }) {
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', inset: 0, zIndex: 6, overflow: 'hidden' }}>
      {children}
    </View>
  );
}

/** The panel's own close button, shown only while it covers the page. */
export function ClosePanel() {
  const { onClose } = use(PanelContext);
  return onClose ? <RoundButton icon="close" label="Close" plain onPress={onClose} /> : null;
}

// ---------------------------------------------------------------------------------------------
// Charts

type MonthBar = { label: string; value: number; text: string };

/** Six months as bars. With a limit, a dashed line marks it and the months that went over it change color. */
export function MonthBars({ bars, selected, onSelect, limit, height = 110 }: { bars: MonthBar[]; selected: number; onSelect?: (index: number) => void; limit?: number | null; height?: number }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const peak = Math.max(1, ...bars.map((b) => Math.abs(b.value)), (limit ?? 0) * 1.05);
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        {bars.map((b, i) => {
          const on = i === selected;
          const over = limit != null && b.value > limit;
          // An amount that would sit on the dashed line goes above it.
          const under = limit == null ? 0 : ((limit - Math.abs(b.value)) / peak) * height;
          const lift = under > -3 && under < 24 ? Math.max(under, 0) + 2 : 0;
          const column = (
            <>
              <Txt numberOfLines={1} style={{ fontSize: 12.5, fontWeight: on ? '700' : '500', color: on ? c.ink : c.textSecondary, zIndex: 1 }}>
                {b.text}
              </Txt>
              <Animated.View
                style={{
                  width: '100%',
                  maxWidth: 38,
                  marginTop: 4 + lift,
                  height: ready || reduced ? Math.max(4, (Math.abs(b.value) / peak) * height) : 4,
                  borderTopLeftRadius: 7,
                  borderTopRightRadius: 7,
                  backgroundColor: over ? c.warning : on ? c.accent : c.second,
                  transitionProperty: ['height', 'backgroundColor'],
                  transitionDuration: [reduced ? 0 : DURATION.number, DURATION.small],
                  transitionTimingFunction: CSS_EASE.out,
                }}
              />
              <Txt style={{ fontSize: 12.5, lineHeight: 18, marginTop: 8, fontWeight: on ? '700' : '500', color: on ? c.ink : c.textSecondary }}>{b.label}</Txt>
            </>
          );
          const style: ViewStyle = { flex: 1, minWidth: 0, alignItems: 'center', borderRadius: 12, paddingVertical: 4 };
          return onSelect ? (
            <Press key={b.label} feel="button" accessibilityLabel={`${b.label}: ${b.text}`} aria-pressed={on} onPress={() => onSelect(i)} style={style}>
              {column}
            </Press>
          ) : (
            <View key={b.label} style={style}>
              {column}
            </View>
          );
        })}
      </View>
      {limit != null ? (
        <Animated.View
          pointerEvents="none"
          entering={APPEAR}
          exiting={VANISH}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            // 30 is the room under the bars: their labels and padding.
            bottom: 30 + (limit / peak) * height,
            borderTopWidth: 2,
            borderStyle: 'dashed',
            borderColor: c.ink,
            transitionProperty: 'bottom',
            transitionDuration: reduced ? 0 : DURATION.tab,
          }}
        />
      ) : null}
    </View>
  );
}

/** A mark on a bar, such as where in the month today is. */
export function Mark({ at, behind }: { at: number; behind?: string }) {
  const { c } = useTheme();
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: `${at * 100}%`, top: -4, bottom: -4, width: 3, marginLeft: -1.5, borderRadius: 2, backgroundColor: c.ink, boxShadow: `0 0 0 2px ${behind ?? c.card}` }, BLEND]}
    />
  );
}

/** What a total is made of, as one bar and a list. */
export function Parts({ parts }: { parts: { label: string; value: number; text: string; color: string }[] }) {
  const reduced = useReducedMotion();
  return (
    <>
      <View aria-hidden style={{ flexDirection: 'row', gap: 2, height: 28, marginBottom: 12 }}>
        {parts.map((p) => (
          <Animated.View
            key={p.label}
            style={{ flexGrow: Math.max(p.value, 0), flexBasis: 0, minWidth: p.value > 0 ? 4 : 0, borderRadius: 5, backgroundColor: p.color, transitionProperty: ['flexGrow', 'backgroundColor'], transitionDuration: [reduced ? 0 : DURATION.number, DURATION.blend] }}
          />
        ))}
      </View>
      {parts.map((p) => (
        <View key={p.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 }}>
          <Animated.View style={[{ width: 10, height: 10, borderRadius: 3, backgroundColor: p.color }, BLEND]} />
          <Txt style={{ flex: 1, fontSize: 15 }}>{p.label}</Txt>
          <Roll style={{ fontSize: 15, fontWeight: '600' }}>{p.text}</Roll>
        </View>
      ))}
    </>
  );
}

/** Where the pointer was when something was pressed. */
export const pointOf = (e: GestureResponderEvent) => ({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });

export const useKit = makeStyles((c) =>
  StyleSheet.create({
    panel: { backgroundColor: c.card, borderRadius: Radius.lg, paddingVertical: 22, paddingHorizontal: Spacing.xl + 4, minWidth: 0 },
    list: { paddingTop: 20, paddingHorizontal: 10, paddingBottom: 10 },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, minHeight: 28 },
    h2: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
    h3: { fontSize: 14, fontWeight: '600', color: c.textSecondary },
    dim: { fontSize: 15, lineHeight: 21, color: c.textSecondary },
    small: { fontSize: 13.5, lineHeight: 19 },
    huge: { fontSize: 48, lineHeight: 56, fontWeight: '700', letterSpacing: -2 },
    big: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -1.2 },
    mid: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.7 },
    amount: { fontSize: 15, fontWeight: '600' },
    figure: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 16, minHeight: 56 },
    tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: GAP },
    button: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 22, borderRadius: 23 },
    tip: { position: 'absolute' },
    tipBox: { backgroundColor: c.ink, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 6 },
    tipText: { fontSize: 13, fontWeight: '600', color: c.card },
    box: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, backgroundColor: c.background },
    boxOnPage: { borderRadius: 22, backgroundColor: c.card },
    input: { flex: 1, minWidth: 0, height: '100%', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 15, color: c.ink, paddingVertical: 0 },
    side: { backgroundColor: c.card, borderRadius: Radius.lg, paddingVertical: 22, paddingHorizontal: 24, maxHeight: '100%' },
    drawer: { position: 'absolute', top: 0, right: 0, bottom: 0, width: 400, maxWidth: '100%', borderTopLeftRadius: 28, borderBottomLeftRadius: 28, overflow: 'hidden', boxShadow: '0 0 60px rgba(20,16,50,0.25)' },
  }),
);
