import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ViewStyle } from 'react-native';

import type { Kind, Options } from './view-transition';

/** A screen that takes longer than this to appear is shown without waiting for it. */
const PATIENCE = 400;

let running: ViewTransition | null = null;
let waiting: (() => void) | null = null;

/** Called by a screen once it is on the page. */
export function arrived() {
  waiting?.();
  waiting = null;
}

/**
 * Makes a change and lets the browser move from the old picture of the page to the new one. How each kind
 * looks is in desktop.css. Browsers without view transitions, and people who prefer less motion, get the
 * change at once.
 */
export function transition(kind: Kind, update: () => void, { carry = [], opens, from }: Options = {}) {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
  const root = document.documentElement;
  const carried: HTMLElement[] = [];
  const name = (id: string, as: string) => {
    const element = document.getElementById(id);
    if (!element) return false;
    element.style.setProperty('view-transition-name', as);
    carried.push(element);
    return true;
  };
  const unname = () => carried.splice(0).forEach((element) => element.style.removeProperty('view-transition-name'));

  const pairs = carry.filter(([start], i) => name(start, `carry-${i}`));
  root.dataset.transition = kind;
  if (from) {
    root.style.setProperty('--from-x', `${from.x}px`);
    root.style.setProperty('--from-y', `${from.y}px`);
  }

  const current = document.startViewTransition(async () => {
    const there = opens
      ? new Promise<void>((resolve) => {
          waiting = resolve;
          setTimeout(resolve, PATIENCE);
        })
      : null;
    flushSync(update);
    await there;
    unname();
    pairs.forEach(([, end], i) => name(end, `carry-${i}`));
  });
  running = current;
  // A transition that is cut short by the next one, or by a hidden window, is not an error.
  current.ready.catch(() => {});
  current.finished
    .catch(() => {})
    .then(() => {
      unname();
      if (running === current) delete root.dataset.transition;
    });
}

export function useEntered(value: boolean, on: boolean) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (shown === value) return;
    if (on) transition(value ? 'enter' : 'leave', () => setShown(value));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setShown(value);
  }, [value, shown, on]);
  return shown;
}

export function named(name: string) {
  return { viewTransitionName: name } as ViewStyle;
}
