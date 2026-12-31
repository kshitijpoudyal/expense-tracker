import type { ViewStyle } from 'react-native';

/**
 * - `page`: another screen of the desktop layout.
 * - `pick`: something in a list opens in the panel beside it.
 * - `scheme`: new colors spread from where you clicked.
 * - `enter` and `leave`: signing in and out.
 */
export type Kind = 'page' | 'pick' | 'scheme' | 'enter' | 'leave';

export type Options = {
  /** Pairs of element ids. What the first shows moves to where the second appears. */
  carry?: [from: string, to: string][];
  /** The update opens a screen, which says when it is there with `arrived`. */
  opens?: boolean;
  /** Where the change starts, for `scheme`. */
  from?: { x: number; y: number };
};

/** Makes a change with a browser view transition. Only the desktop web layout uses it; elsewhere it just makes the change. */
export function transition(_kind: Kind, update: () => void, _options?: Options) {
  update();
}

export function arrived() {}

/** Follows `value`, with a transition when it changes. Phones have their own screen transitions. */
export function useEntered(value: boolean, _on: boolean) {
  return value;
}

/** Marks an element that moves on its own during a transition. */
export function named(_name: string): ViewStyle | null {
  return null;
}
