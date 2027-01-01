import { useState, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { CSS_EASE, DURATION } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** `row` tints and barely shrinks, for full-width list rows. `button` shrinks a little more. */
  feel?: 'button' | 'row';
  /** On the web, counts clicks under this name (see `+html.tsx`). Fixed words only, never anything about the visitor. */
  count?: string;
};

/** Everything you can tap. It responds as the finger lands and commits when it lifts. */
export function Tap({ children, style, feel = 'button', count, disabled, accessibilityState, onPressIn, onPressOut, ...props }: Props) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const down = pressed && !disabled;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      pressRetentionOffset={16}
      {...props}
      {...(count && !disabled ? { dataSet: { count } } : null)}
      disabled={disabled}
      accessibilityState={{ disabled: Boolean(disabled), ...accessibilityState }}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      style={[
        style,
        { opacity: disabled ? 0.5 : down && reduced ? 0.7 : 1, transform: [{ scale: down && !reduced ? (feel === 'row' ? 0.985 : 0.97) : 1 }] },
        down && feel === 'row' ? { backgroundColor: c.soft } : null,
        {
          transitionProperty: ['transform', 'opacity', 'backgroundColor', 'borderColor'],
          transitionDuration: DURATION.press,
          transitionTimingFunction: CSS_EASE.out,
        },
      ]}>
      {children}
    </AnimatedPressable>
  );
}
