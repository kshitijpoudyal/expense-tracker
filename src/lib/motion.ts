import type { TextStyle, ViewStyle } from 'react-native';
import { cubicBezier, Easing, FadeIn, FadeInUp, FadeOut, FadeOutUp, LinearTransition, type CSSTransitionProperties } from 'react-native-reanimated';

/**
 * Every animation in the app takes its timing from here. The more often something happens, the
 * shorter it is. With the phone's reduced motion setting on, Reanimated skips the ones built from
 * these builders, and components that move or roll fall back to a fade (see `useReducedMotion`).
 */
export const DURATION = {
  tab: 120,
  page: 170,
  press: 130,
  small: 180,
  move: 220,
  blend: 280,
  sheet: 320,
  number: 420,
  draw: 700,
  intro: 1100,
  scheme: 560,
} as const;

/**
 * On a busy frame an animation can be asked for a moment just before its start. A bare curve answers
 * with a value outside its range, which shows as a jump the wrong way, so time is held to 0 to 1.
 */
function curve(x1: number, y1: number, x2: number, y2: number) {
  const bezier = Easing.bezierFn(x1, y1, x2, y2);
  return (t: number) => {
    'worklet';
    return bezier(Math.max(0, Math.min(1, t)));
  };
}

export const EASE = {
  out: curve(0.23, 1, 0.32, 1),
  inOut: curve(0.77, 0, 0.175, 1),
  sheet: curve(0.32, 0.72, 0, 1),
};

/** The same curves for styles that use transitions. */
export const CSS_EASE = {
  out: cubicBezier(0.23, 1, 0.32, 1),
  inOut: cubicBezier(0.77, 0, 0.175, 1),
};

/** Colors that change, when a scheme is picked or something is selected, blend instead of snapping. */
export const BLEND_TEXT: CSSTransitionProperties<TextStyle> = {
  transitionProperty: ['color'],
  transitionDuration: DURATION.blend,
  transitionTimingFunction: 'ease-out',
};
export const BLEND: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: ['backgroundColor', 'borderColor'],
  transitionDuration: DURATION.blend,
  transitionTimingFunction: 'ease-out',
};

/** And once more for the builders below, which only take curves in this form on the web. */
const OUT = Easing.bezier(0.23, 1, 0.32, 1);
const IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

/** Content that appears or goes away inside a screen. */
export const APPEAR = FadeIn.duration(DURATION.small);
export const VANISH = FadeOut.duration(DURATION.tab);

/** A row arriving at its place in a list. */
export const ROW_IN = FadeInUp.duration(260).easing(OUT);

/** Everything below a change slides to its new place. */
export const REFLOW = LinearTransition.duration(DURATION.move).easing(IN_OUT);

export const NOTICE_IN = FadeInUp.duration(260).easing(OUT);
export const NOTICE_OUT = FadeOutUp.duration(DURATION.small).easing(OUT);
