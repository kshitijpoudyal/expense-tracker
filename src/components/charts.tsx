import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import type { Intro } from '@/components/count-up';
import { Tap } from '@/components/tap';
import { Txt } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { tick } from '@/lib/haptics';
import { APPEAR, BLEND, CSS_EASE, DURATION, EASE, VANISH } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// ---------------------------------------------------------------------------------------------
// Lines

/**
 * Every line is drawn with this many points, so any line can turn into any other. A 31-day month
 * has 30 steps, which divide 90 evenly, so its days fall exactly on points.
 */
const POINTS = 91;

/** A line's heights at evenly spaced points, from 0 at the bottom of the chart to 1 at the top. */
function resample(values: number[], min: number, max: number) {
  const last = values.length - 1;
  return Array.from({ length: POINTS }, (_, i) => {
    const at = (i / (POINTS - 1)) * last;
    const low = Math.floor(at);
    const value = values[low] + (values[Math.min(low + 1, last)] - values[low]) * (at - low);
    return (value - min) / (max - min || 1);
  });
}

type Line = {
  from: SharedValue<number[]>;
  to: SharedValue<number[]>;
  /** How far across the chart the line reaches, 0 to 1. */
  spanFrom: SharedValue<number>;
  spanTo: SharedValue<number>;
  /** 0 while on the old shape, 1 once on the new one. */
  morph: SharedValue<number>;
  /** How much of the line has been drawn, 0 to 1. */
  drawn: SharedValue<number>;
};

function heightAt(line: Line, at: number) {
  'worklet';
  const i = Math.max(0, Math.min(POINTS - 1, at));
  const low = Math.floor(i);
  const high = Math.min(low + 1, POINTS - 1);
  const m = line.morph.get();
  const a = line.from.get();
  const b = line.to.get();
  const l = a[low] + (b[low] - a[low]) * m;
  const h = a[high] + (b[high] - a[high]) * m;
  return l + (h - l) * (i - low);
}

function spanOf(line: Line) {
  'worklet';
  return line.spanFrom.get() + (line.spanTo.get() - line.spanFrom.get()) * line.morph.get();
}

const TOP = 8;

function useLine(values: number[], min: number, max: number, span: number, intro?: SharedValue<number>): Line {
  const reduced = useReducedMotion();
  const target = useMemo(() => resample(values, min, max), [values, min, max]);
  const from = useSharedValue(target);
  const to = useSharedValue(target);
  const spanFrom = useSharedValue(span);
  const spanTo = useSharedValue(span);
  const morph = useSharedValue(1);
  const own = useSharedValue(reduced ? 1 : 0);
  const drawn = intro ?? own;
  // The arrays are rebuilt on every render; this tells a new shape from the same one.
  const key = `${span}|${target.map((v) => v.toFixed(3)).join()}`;
  const shown = useRef(key);

  useEffect(() => {
    own.set(withTiming(1, { duration: DURATION.draw, easing: EASE.out }));
  }, [own]);

  useEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    // Starts from wherever the line is now, so a change in the middle of another one doesn't jump.
    const now = Array.from({ length: POINTS }, (_, i) => heightAt({ from, to, spanFrom, spanTo, morph, drawn }, i));
    spanFrom.set(spanOf({ from, to, spanFrom, spanTo, morph, drawn }));
    from.set(now);
    to.set(target);
    spanTo.set(span);
    morph.set(0);
    morph.set(withTiming(1, { duration: reduced ? 0 : DURATION.number, easing: EASE.out }));
  }, [key, target, span, reduced, from, to, spanFrom, spanTo, morph, drawn]);

  return useMemo(() => ({ from, to, spanFrom, spanTo, morph, drawn }), [from, to, spanFrom, spanTo, morph, drawn]);
}

/** The line as an SVG path, down to the baseline and back when `area` is set. */
function pathOf(line: Line, width: number, height: number, area: boolean) {
  'worklet';
  const reach = spanOf(line) * width;
  const end = line.drawn.get() * (POINTS - 1);
  const y = (at: number) => TOP + (1 - heightAt(line, at)) * (height - TOP);
  const x = (at: number) => (at / (POINTS - 1)) * reach;
  let d = `M0,${y(0).toFixed(1)}`;
  for (let i = 1; i < end; i++) d += `L${x(i).toFixed(1)},${y(i).toFixed(1)}`;
  d += `L${x(end).toFixed(1)},${y(end).toFixed(1)}`;
  return area ? `${d}L${x(end).toFixed(1)},${height}L0,${height}Z` : d;
}

function LinePath({ line, width, height, color, strong }: { line: Line; width: number; height: number; color: string; strong: boolean }) {
  const stroke = useAnimatedProps(() => ({ d: pathOf(line, width, height, false) }));
  return <AnimatedPath animatedProps={stroke} stroke={color} strokeWidth={strong ? 3 : 2} fill="none" strokeLinejoin="round" strokeLinecap="round" />;
}

function AreaPath({ line, width, height, color }: { line: Line; width: number; height: number; color: string }) {
  const area = useAnimatedProps(() => ({ d: pathOf(line, width, height, true) }));
  return <AnimatedPath animatedProps={area} fill={color} fillOpacity={0.1} />;
}

/** Three or so round numbers that cover the range, for the grid lines. */
export function niceTicks(min: number, max: number) {
  const rough = (max - min) / 3 || 1;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * size).find((s) => s >= rough) ?? rough;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + step * 0.001; t += step) ticks.push(t);
  return ticks;
}

/**
 * One line, with an optional quieter one to compare it to. Press and drag across it to read off a
 * point: `onScrub` gets the index of the nearest value, or null when you let go.
 */
export function LineChart({
  values,
  compare,
  steps,
  height = 140,
  zero,
  yLabel,
  xLabels,
  onScrub,
  label,
  bare,
  intro,
}: {
  values: number[];
  compare?: number[];
  /** How many values the full width stands for, when `values` doesn't reach the end yet. */
  steps?: number;
  height?: number;
  /** Starts the scale at zero rather than near the lowest value. */
  zero?: boolean;
  yLabel: (value: number) => string;
  xLabels?: { at: number; text: string }[];
  onScrub?: (index: number | null) => void;
  /** What the chart shows, for screen readers. */
  label: string;
  /** Only the line, without the scale beside it, for a small chart. */
  bare?: boolean;
  /** Draws the line in step with a `CountUp`, in place of the chart's own shorter drawing. */
  intro?: Intro;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const all = compare ? [...values, ...compare] : values;
  const low = zero ? Math.min(0, ...all) : Math.min(...all);
  const high = Math.max(...all);
  const pad = (high - low) * 0.12 || Math.abs(high) * 0.05 || 1;
  const min = zero ? low : low - pad;
  const max = high + (zero ? 0 : pad) || 1;
  const ticks = niceTicks(min, max);
  const longest = Math.max(steps ?? 0, values.length, compare?.length ?? 0);
  const share = (length: number) => (longest <= 1 ? 1 : (length - 1) / (longest - 1));

  const progress = intro?.progress;
  const main = useLine(values, min, max, share(values.length), progress);
  // Hooks can't be skipped, so without a comparison this one follows the main line and isn't drawn.
  const other = useLine(compare ?? values, min, max, share((compare ?? values).length), progress);

  const start = intro?.start;
  useEffect(() => {
    if (width > 0) start?.();
  }, [width, start]);

  // Where the finger is, as an index into the values, or -1 when it isn't on the chart.
  const cursor = useSharedValue(-1);
  const count = values.length;
  const gesture = useMemo(() => {
    const move = (x: number) => {
      'worklet';
      if (!width || longest < 2) return;
      const index = Math.max(0, Math.min(count - 1, Math.round((x / width) * (longest - 1))));
      if (index === cursor.get()) return;
      // Reading off a point needs the whole line, so touching the chart ends its intro.
      if (progress && progress.get() < 1) progress.set(1);
      cursor.set(index);
      scheduleOnRN(tick);
      if (onScrub) scheduleOnRN(onScrub, index);
    };
    const stop = () => {
      'worklet';
      if (cursor.get() < 0) return;
      cursor.set(-1);
      if (onScrub) scheduleOnRN(onScrub, null);
    };
    const pan = Gesture.Pan()
      .activeOffsetX([-6, 6])
      .failOffsetY([-12, 12])
      .onStart((e) => move(e.x))
      .onUpdate((e) => move(e.x))
      .onFinalize(stop);
    const hover = Gesture.Hover()
      .onChange((e) => move(e.x))
      .onFinalize(stop);
    return Gesture.Simultaneous(pan, hover);
  }, [width, longest, count, onScrub, cursor, progress]);

  const dot = useAnimatedStyle(() => {
    const at = cursor.get();
    const place = at < 0 || count < 2 ? main.drawn.get() * (POINTS - 1) : (at / (count - 1)) * (POINTS - 1);
    return {
      transform: [
        { translateX: (place / (POINTS - 1)) * spanOf(main) * width - 6 },
        { translateY: TOP + (1 - heightAt(main, place)) * (height - TOP) - 6 },
      ],
    };
  });
  const rule = useAnimatedStyle(() => ({
    opacity: withTiming(cursor.get() < 0 ? 0 : 1, { duration: DURATION.tab }),
    transform: [{ translateX: longest > 1 ? (Math.max(cursor.get(), 0) / (longest - 1)) * width : 0 }],
  }));

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.chart}>
      <View style={{ width: bare ? 0 : 46, height }}>
        {(bare ? [] : ticks).map((t) => (
          <Animated.View key={t} entering={APPEAR} exiting={VANISH} style={[styles.yLabel, { top: TOP + (1 - (t - min) / (max - min)) * (height - TOP) - 9 }]}>
            <Txt allowFontScaling={false} numberOfLines={1} style={styles.axis}>
              {yLabel(t)}
            </Txt>
          </Animated.View>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <GestureDetector gesture={gesture} touchAction="pan-y" userSelect="none">
          <View style={{ height }} collapsable={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {(bare ? [] : ticks).map((t) => (
              <Animated.View
                key={t}
                entering={APPEAR}
                exiting={VANISH}
                style={[styles.grid, { top: TOP + (1 - (t - min) / (max - min)) * (height - TOP) }]}
              />
            ))}
            {width > 0 ? (
              <>
                <Svg width={width} height={height} style={styles.svg}>
                  <AreaPath line={main} width={width} height={height} color={c.accent} />
                  {compare ? <LinePath line={other} width={width} height={height} color={c.second} strong={false} /> : null}
                  <LinePath line={main} width={width} height={height} color={c.accent} strong />
                </Svg>
                <Animated.View pointerEvents="none" style={[styles.rule, rule]} />
                <Animated.View pointerEvents="none" style={[styles.dot, dot]} />
              </>
            ) : null}
          </View>
        </GestureDetector>
        {xLabels ? (
          <View style={styles.xAxis}>
            {xLabels.map(({ at, text }) => {
              const left = longest > 1 ? (at / (longest - 1)) * width : 0;
              // The first and last stay inside the chart; the others are centered on their point.
              const align = at === 0 ? 'left' : at >= longest - 1 ? 'right' : 'center';
              return (
                <Animated.View key={`${at}-${text}`} entering={APPEAR} exiting={VANISH} style={[styles.xLabel, { left: left - (align === 'left' ? 0 : align === 'right' ? 60 : 30) }]}>
                  <Txt allowFontScaling={false} numberOfLines={1} style={[styles.axis, { textAlign: align }]}>
                    {text}
                  </Txt>
                </Animated.View>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function Legend({ items }: { items: { color: string; label: string }[] }) {
  const styles = useStyles();
  return (
    <View style={styles.legend}>
      {items.map((i) => (
        <View key={i.label} style={styles.legendItem}>
          <Animated.View style={[styles.swatch, { backgroundColor: i.color }, BLEND]} />
          <Txt style={styles.legendText}>{i.label}</Txt>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Ring

type Slice = { id: string; value: number; color: string };

/**
 * A ring of shares. When the shares change, every arc moves to its new place; one that is gone
 * closes up, and a new one opens. Tapping an arc selects it and quiets the rest.
 */
export function Donut({
  data,
  size = 216,
  stroke = 26,
  selected,
  onSelect,
  onHover,
  children,
}: {
  data: Slice[];
  size?: number;
  stroke?: number;
  selected?: string | null;
  onSelect?: (id: string) => void;
  /** Gets the arc the pointer is on. Only on the web. */
  onHover?: (id: string) => void;
  children?: ReactNode;
}) {
  const { c } = useTheme();
  // Slices that have left are kept at zero width, so they can close instead of vanishing.
  const [gone, setGone] = useState<Slice[]>([]);
  const [last, setLast] = useState(data);
  const same = last.length === data.length && last.every((s, i) => s.id === data[i].id && s.color === data[i].color && s.value === data[i].value);
  if (!same) {
    setLast(data);
    setGone([...gone, ...last].filter((s, i, list) => !data.some((d) => d.id === s.id) && list.findIndex((o) => o.id === s.id) === i));
  }
  const total = data.reduce((t, d) => t + d.value, 0) || 1;
  const arcs = data.map((d, i) => {
    const before = data.slice(0, i).reduce((t, x) => t + x.value, 0);
    return { ...d, start: before / total, end: (before + d.value) / total };
  });
  const closing = gone.filter((g) => !data.some((d) => d.id === g.id)).map((g) => ({ ...g, start: 1, end: 1 }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Path d={arcPath(size, stroke, 0, 0.99999, 0)} stroke={c.track} strokeWidth={stroke} strokeOpacity={data.length ? 0 : 1} fill="none" />
        {[...arcs, ...closing].map((a) => (
          <Arc
            key={a.id}
            {...a}
            size={size}
            stroke={stroke}
            gap={data.length > 1 ? 3 : 0}
            state={!selected ? 'plain' : selected === a.id ? 'selected' : 'quiet'}
            onPress={onSelect ? () => onSelect(a.id) : undefined}
            onEnter={onHover ? () => onHover(a.id) : undefined}
          />
        ))}
      </Svg>
      <View pointerEvents="none" style={{ alignItems: 'center', width: size - stroke * 2 - 20 }}>
        {children}
      </View>
    </View>
  );
}

function arcPath(size: number, stroke: number, start: number, end: number, gap: number) {
  'worklet';
  const r = (size - stroke - 6) / 2;
  const trim = gap / (2 * Math.PI * r) / 2;
  const from = start + trim;
  const to = Math.min(end - trim, start + 0.99999);
  if (to - from < 0.001) return 'M0,0';
  const point = (at: number) => {
    const angle = at * 2 * Math.PI - Math.PI / 2;
    return `${(size / 2 + r * Math.cos(angle)).toFixed(2)},${(size / 2 + r * Math.sin(angle)).toFixed(2)}`;
  };
  return `M${point(from)}A${r},${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${point(to)}`;
}

function Arc({
  start,
  end,
  color,
  size,
  stroke,
  gap,
  state,
  onPress,
  onEnter,
}: {
  start: number;
  end: number;
  color: string;
  size: number;
  stroke: number;
  gap: number;
  state: 'plain' | 'selected' | 'quiet';
  onPress?: () => void;
  onEnter?: () => void;
}) {
  const reduced = useReducedMotion();
  // The ring opens clockwise from the top the first time it shows.
  const a = useSharedValue(reduced ? start : 0);
  const b = useSharedValue(reduced ? end : 0);
  const lift = useSharedValue(state === 'selected' ? 1 : 0);
  const quiet = useSharedValue(state === 'quiet' ? 1 : 0);

  useEffect(() => {
    const move = { duration: reduced ? 0 : DURATION.number, easing: EASE.out };
    a.set(withTiming(start, move));
    b.set(withTiming(end, move));
  }, [start, end, reduced, a, b]);

  useEffect(() => {
    lift.set(withTiming(state === 'selected' ? 1 : 0, { duration: DURATION.small }));
    quiet.set(withTiming(state === 'quiet' ? 1 : 0, { duration: DURATION.small }));
  }, [state, lift, quiet]);

  const props = useAnimatedProps(() => ({
    d: arcPath(size, stroke, a.get(), b.get(), gap),
    strokeWidth: stroke + lift.get() * 6,
    strokeOpacity: 1 - quiet.get() * 0.65,
  }));
  const pointer = onEnter ? { onPointerEnter: onEnter } : null;
  return <AnimatedPath animatedProps={props} stroke={color} fill="none" onPress={onPress} {...pointer} />;
}

// ---------------------------------------------------------------------------------------------
// Bars

type Bar = { label: string; values: number[]; caption?: string };

/** Columns you can tap. They grow from the baseline when they first show and move when the numbers change. */
export function Bars({
  bars,
  colors,
  selected,
  onSelect,
  height = 120,
  columnWidth,
  wide,
  describe,
}: {
  bars: Bar[];
  /** One color for each value in a column. */
  colors: string[];
  selected: number;
  onSelect: (index: number) => void;
  height?: number;
  /** A fixed width makes the columns scroll sideways, starting at the last one. */
  columnWidth?: number;
  /** Thicker bars, for a chart that takes up most of a desktop window. */
  wide?: boolean;
  describe: (bar: Bar) => string;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const scroller = useRef<ScrollView>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const peak = Math.max(1, ...bars.flatMap((b) => b.values.map(Math.abs)));

  const columns = bars.map((bar, i) => {
    const active = i === selected;
    return (
      <Tap
        key={i}
        accessibilityLabel={describe(bar)}
        accessibilityState={{ selected: active }}
        onPress={() => {
          if (active) return;
          tick();
          onSelect(i);
        }}
        style={[styles.column, columnWidth ? { width: columnWidth } : { flex: 1 }]}>
        {bar.caption ? (
          <Txt allowFontScaling={false} numberOfLines={1} style={[styles.caption, { color: active ? c.ink : c.textSecondary }]}>
            {bar.caption}
          </Txt>
        ) : null}
        <View style={[styles.pair, { height }]}>
          {bar.values.map((v, k) => (
            <Animated.View
              key={k}
              style={{
                flex: 1,
                maxWidth: wide ? 20 : bar.values.length > 1 ? 11 : 30,
                height: ready || reduced ? Math.max(4, (Math.abs(v) / peak) * height) : 4,
                borderRadius: bar.values.length > 1 ? 4 : 7,
                backgroundColor: colors[k],
                opacity: active ? 1 : 0.42,
                transitionProperty: ['height', 'opacity', 'backgroundColor'],
                transitionDuration: [reduced ? 0 : DURATION.number, DURATION.small, DURATION.blend],
                transitionTimingFunction: CSS_EASE.out,
              }}
            />
          ))}
        </View>
        <Animated.View style={[styles.columnLabel, { backgroundColor: active ? c.soft : `${c.soft}00` }, BLEND, { transitionDuration: DURATION.small }]}>
          <Txt allowFontScaling={false} numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '600', color: active ? c.accent : c.textSecondary }}>
            {bar.label}
          </Txt>
        </Animated.View>
      </Tap>
    );
  });

  if (!columnWidth) return <View style={styles.columns}>{columns}</View>;
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.columns, { minWidth: '100%', justifyContent: 'space-around' }]}
      onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}>
      {columns}
    </ScrollView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    chart: { flexDirection: 'row' },
    svg: { overflow: 'visible' },
    yLabel: { position: 'absolute', left: 0, right: 8 },
    axis: { fontSize: 11.5, lineHeight: 18, color: c.textSecondary, fontVariant: ['tabular-nums'] },
    grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: c.border },
    xAxis: { height: 20, marginTop: 4 },
    xLabel: { position: 'absolute', width: 60 },
    rule: { position: 'absolute', left: -0.5, top: 0, bottom: 0, width: 1, backgroundColor: c.textSecondary },
    dot: { position: 'absolute', left: 0, top: 0, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: c.card, backgroundColor: c.accent },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.lg, marginTop: Spacing.sm },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
    swatch: { width: 16, height: 4, borderRadius: 2 },
    legendText: { fontSize: 13.5, color: c.textSecondary },
    columns: { flexDirection: 'row', alignItems: 'flex-end' },
    column: { alignItems: 'center', paddingVertical: Spacing.xs },
    pair: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3, alignSelf: 'stretch', paddingHorizontal: 6 },
    caption: { fontSize: 12, fontWeight: '600', marginBottom: 6, fontVariant: ['tabular-nums'] },
    columnLabel: { marginTop: Spacing.sm, paddingHorizontal: 9, paddingVertical: 4, borderRadius: Radius.pill },
  }),
);
