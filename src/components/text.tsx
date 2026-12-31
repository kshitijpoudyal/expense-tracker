import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, Text, TextInput, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { FadeIn, LayoutAnimationConfig, useReducedMotion } from 'react-native-reanimated';

import { Radius, Spacing } from '@/constants/theme';
import type { IconName } from '@/data/types';
import { APPEAR, BLEND, BLEND_TEXT, CSS_EASE, DURATION, VANISH } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

/** Each weight of the app's typeface is its own font file, so the weight picks the family. */
const FAMILY: Record<string, string> = {
  '400': 'PlusJakartaSans_500Medium',
  '500': 'PlusJakartaSans_500Medium',
  '600': 'PlusJakartaSans_600SemiBold',
  '700': 'PlusJakartaSans_700Bold',
  '800': 'PlusJakartaSans_700Bold',
};
const ICON_FAMILY = Object.keys(Ionicons.font)[0];

function withFamily(style: StyleProp<TextStyle>): TextStyle {
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  return { fontFamily: FAMILY[String(fontWeight ?? '500')] ?? FAMILY['500'], ...rest };
}

/** All text in the app. Its color blends when the color scheme changes. */
export function Txt({ style, ...props }: TextProps) {
  const { c } = useTheme();
  return <Animated.Text {...props} style={[{ color: c.ink }, withFamily(style), BLEND_TEXT]} />;
}

/** Bold or lighter words inside a `Txt`. */
export function Span({ style, ...props }: TextProps) {
  return <Text {...props} style={withFamily(style)} />;
}

export function Icon({ name, size = 22, color, style }: { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  const glyph = Ionicons.glyphMap[name];
  return (
    <Animated.Text
      allowFontScaling={false}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no"
      selectable={false}
      style={[{ fontFamily: ICON_FAMILY, fontSize: size, lineHeight: size, width: size, textAlign: 'center', color: color ?? c.ink }, style, BLEND_TEXT]}>
      {typeof glyph === 'number' ? String.fromCodePoint(glyph) : glyph}
    </Animated.Text>
  );
}

/** A text field. The border takes the scheme's color while you type in it. */
export function Field({ style, onFocus, onBlur, ref, ...props }: TextInputProps & { ref?: Ref<TextInput> }) {
  const { c, dark } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Animated.View style={[{ borderWidth: 1.5, borderRadius: Radius.sm, backgroundColor: c.background, borderColor: focused ? c.accent : c.border }, BLEND, { transitionDuration: DURATION.small }]}>
      <TextInput
        ref={ref}
        placeholderTextColor={c.textSecondary}
        selectionColor={c.accent}
        keyboardAppearance={dark ? 'dark' : 'light'}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[{ fontFamily: FAMILY['500'], fontSize: 16, color: c.ink, paddingHorizontal: Spacing.lg, paddingVertical: 14 }, webOutline, style]}
      />
    </Animated.View>
  );
}

/** The border already shows focus, so the browser's own outline is turned off. */
export const webOutline = (process.env.EXPO_OS === 'web' ? { outlineStyle: 'none' } : null) as TextStyle | null;

/** Cross-fades to new content whenever `id` changes. Nothing plays the first time it shows. */
export function Swap({ id, children, style }: { id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <LayoutAnimationConfig skipEntering skipExiting>
      <Animated.View key={id} entering={APPEAR} exiting={VANISH} style={style}>
        {children}
      </Animated.View>
    </LayoutAnimationConfig>
  );
}

/** Text that cross-fades to its new wording. */
export function SwapText({ children, containerStyle, ...props }: Omit<TextProps, 'children'> & { children: string; containerStyle?: StyleProp<ViewStyle> }) {
  return (
    <Swap id={children} style={containerStyle}>
      <Txt {...props}>{children}</Txt>
    </Swap>
  );
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const MAX_SCALE = 1.5;

/**
 * An amount whose digits roll to their new value. Until the value first changes it is plain text, so
 * a long list of amounts costs nothing extra.
 */
export function Roll({ children: text, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const reduced = useReducedMotion();
  const fontScale = Math.min(useWindowDimensions().fontScale, MAX_SCALE);
  // What the columns show now. It trails `text` by a frame, so the columns first appear on the old value and then roll.
  const [shown, setShown] = useState(text);
  const [rolling, setRolling] = useState(false);
  if (!rolling && !reduced && shown !== text) setRolling(true);

  useEffect(() => {
    if (shown === text) return;
    const frame = requestAnimationFrame(() => setShown(text));
    return () => cancelAnimationFrame(frame);
  }, [shown, text]);

  const flat = StyleSheet.flatten(style) ?? {};
  const lineHeight = flat.lineHeight ?? Math.round((flat.fontSize ?? 16) * 1.25);
  const textStyle: TextStyle = { ...flat, lineHeight, fontVariant: ['tabular-nums'] };

  if (reduced) {
    return (
      <SwapText maxFontSizeMultiplier={MAX_SCALE} style={textStyle}>
        {text}
      </SwapText>
    );
  }
  if (!rolling) {
    return (
      <Txt maxFontSizeMultiplier={MAX_SCALE} style={textStyle}>
        {text}
      </Txt>
    );
  }
  const height = lineHeight * fontScale;
  const { marginTop, marginBottom, marginVertical, ...glyphStyle } = textStyle;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} style={{ flexDirection: 'row', marginTop, marginBottom, marginVertical }}>
      <LayoutAnimationConfig skipEntering>
        {[...shown].map((char, i) => {
          // Columns are counted from the right, so $99 becoming $100 adds one on the left.
          const key = shown.length - i;
          const digit = DIGITS.indexOf(char);
          return (
            <Animated.View key={`${key}-${digit < 0 ? char : 'n'}`} entering={FadeIn.duration(DURATION.move)} style={{ height, overflow: 'hidden' }}>
              {digit < 0 ? (
                <Txt maxFontSizeMultiplier={MAX_SCALE} style={glyphStyle}>
                  {char}
                </Txt>
              ) : (
                <Animated.View
                  style={{
                    transform: [{ translateY: -digit * height }],
                    transitionProperty: 'transform',
                    transitionDuration: DURATION.number,
                    transitionTimingFunction: CSS_EASE.out,
                  }}>
                  {DIGITS.map((d) => (
                    <Txt key={d} maxFontSizeMultiplier={MAX_SCALE} style={[glyphStyle, { height }]}>
                      {d}
                    </Txt>
                  ))}
                </Animated.View>
              )}
            </Animated.View>
          );
        })}
      </LayoutAnimationConfig>
    </View>
  );
}
