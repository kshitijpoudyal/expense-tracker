import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { DIGITS, MAX_SCALE, Roll, Txt } from '@/components/text';
import { money } from '@/lib/format';
import { DURATION, EASE } from '@/lib/motion';

export type Intro = {
  /** 0 before anything is drawn, 1 once the whole line is there. */
  progress: SharedValue<number>;
  playing: boolean;
  /** Plays it. Only the first call does anything, so it runs once for each time a screen opens. */
  start: () => void;
};

/**
 * Draws a chart's line and counts its amount up in step. Pass it to a `LineChart`, which starts it once
 * there is something to draw, and to the `CountUp` above it. With reduced motion both are simply there.
 */
export function useIntro(): Intro {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  const [playing, setPlaying] = useState(!reduced);
  const started = useRef(reduced);

  return useMemo(
    () => ({
      progress,
      playing,
      start: () => {
        if (started.current) return;
        started.current = true;
        // Also runs when a finger on the chart cuts it short.
        const done = () => {
          'worklet';
          scheduleOnRN(setPlaying, false);
        };
        progress.set(withTiming(1, { duration: DURATION.intro, easing: EASE.inOut }, done));
      },
    }),
    [progress, playing],
  );
}

/** A whole-dollar amount that reads off `values` at the tip of the line while the intro draws it, and then rolls like any other. */
export function CountUp({ intro, values, children, style }: { intro: Intro; values: number[]; children: number; style?: StyleProp<TextStyle> }) {
  const text = money(children, { cents: false });
  if (!intro.playing || values.length < 2) return <Roll style={style}>{text}</Roll>;
  return <Counter progress={intro.progress} values={[...values.slice(0, -1), children]} label={text} style={style} />;
}

function Counter({ progress, values, label, style }: { progress: SharedValue<number>; values: number[]; label: string; style?: StyleProp<TextStyle> }) {
  const height = useLineHeight(style);
  const negative = values.some((v) => v < 0);
  // Room for the longest amount on the way. Places that aren't in use yet are hidden.
  const places = String(Math.round(Math.max(...values.map(Math.abs)))).length;

  const series = useSharedValue(values);
  const key = values.join();
  useEffect(() => {
    series.set(key.split(',').map(Number));
  }, [key, series]);

  // Where each character sits, to close the gap that the hidden ones leave.
  const signWidth = useSharedValue(0);
  const lefts = useSharedValue<number[]>([]);
  const place = (power: number) => (e: LayoutChangeEvent) => {
    const { x } = e.nativeEvent.layout;
    lefts.set((now) => {
      const next = [...now];
      next[power] = x;
      return next;
    });
  };

  const sign = useAnimatedStyle(() => ({ opacity: tipOf(series.get(), progress.get()) < 0 ? 1 : 0 }));
  const prefix = useAnimatedStyle(() => ({
    transform: [{ translateX: tipOf(series.get(), progress.get()) < 0 ? 0 : -signWidth.get() }],
  }));
  const digits = useAnimatedStyle(() => {
    const value = tipOf(series.get(), progress.get());
    const hidden = (lefts.get()[placesOf(value) - 1] ?? 0) - (lefts.get()[places - 1] ?? 0);
    return { transform: [{ translateX: -hidden - (value < 0 ? 0 : signWidth.get()) }] };
  });

  const glyph = glyphStyle(style);
  const { marginTop, marginBottom, marginVertical } = StyleSheet.flatten(style) ?? {};
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={label} style={{ flexDirection: 'row', marginTop, marginBottom, marginVertical }}>
      {negative ? (
        <Animated.View style={sign} onLayout={(e) => signWidth.set(e.nativeEvent.layout.width)}>
          <Txt maxFontSizeMultiplier={MAX_SCALE} style={glyph}>
            -
          </Txt>
        </Animated.View>
      ) : null}
      <Animated.View style={prefix}>
        <Txt maxFontSizeMultiplier={MAX_SCALE} style={glyph}>
          $
        </Txt>
      </Animated.View>
      <Animated.View style={[{ flexDirection: 'row' }, digits]}>
        {Array.from({ length: places }, (_, i) => places - 1 - i).map((power) => (
          <Place key={power} power={power} height={height} series={series} progress={progress} style={glyph} onLayout={place(power)} />
        ))}
      </Animated.View>
    </View>
  );
}

/** One digit, with the comma after it when it has one. */
function Place({ power, height, series, progress, style, onLayout }: { power: number; height: number; series: SharedValue<number[]>; progress: SharedValue<number>; style: TextStyle; onLayout: (e: LayoutChangeEvent) => void }) {
  const shown = useAnimatedStyle(() => ({ opacity: placesOf(tipOf(series.get(), progress.get())) > power ? 1 : 0 }));
  const column = useAnimatedStyle(() => {
    const digit = Math.floor(Math.abs(tipOf(series.get(), progress.get())) / 10 ** power) % 10;
    return { transform: [{ translateY: -digit * height }] };
  });
  return (
    <Animated.View onLayout={onLayout} style={[{ flexDirection: 'row', height, overflow: 'hidden' }, shown]}>
      <Animated.View style={column}>
        {DIGITS.map((d) => (
          <Txt key={d} maxFontSizeMultiplier={MAX_SCALE} style={[style, { height }]}>
            {d}
          </Txt>
        ))}
      </Animated.View>
      {power > 0 && power % 3 === 0 ? (
        <Txt maxFontSizeMultiplier={MAX_SCALE} style={style}>
          ,
        </Txt>
      ) : null}
    </Animated.View>
  );
}

/** The amount at the tip of a line that is drawn up to `progress`, in whole dollars. */
function tipOf(values: number[], progress: number) {
  'worklet';
  const at = Math.max(0, Math.min(1, progress)) * (values.length - 1);
  const low = Math.floor(at);
  const high = Math.min(low + 1, values.length - 1);
  return Math.round(values[low] + (values[high] - values[low]) * (at - low));
}

function placesOf(value: number) {
  'worklet';
  return String(Math.abs(value)).length;
}

function lineHeightOf(style: StyleProp<TextStyle>) {
  const flat = StyleSheet.flatten(style) ?? {};
  return flat.lineHeight ?? Math.round((flat.fontSize ?? 16) * 1.25);
}

function useLineHeight(style: StyleProp<TextStyle>) {
  return lineHeightOf(style) * Math.min(useWindowDimensions().fontScale, MAX_SCALE);
}

function glyphStyle(style: StyleProp<TextStyle>): TextStyle {
  const { marginTop, marginBottom, marginVertical, ...rest } = StyleSheet.flatten(style) ?? {};
  return { ...rest, lineHeight: lineHeightOf(style), fontVariant: ['tabular-nums'] };
}
