import * as SystemUI from 'expo-system-ui';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { SCHEMES, type Mode, type Palette, type SchemeId } from '@/constants/theme';
import { sessionStorage } from '@/lib/session-storage';

type Theme = {
  c: Palette;
  dark: boolean;
  scheme: SchemeId;
  mode: Mode;
  setScheme: (scheme: SchemeId) => void;
  setMode: (mode: Mode) => void;
  /** A category's color, lightened in dark mode so it stands out from the background. */
  tone: (color: string) => string;
};

const ThemeContext = createContext<Theme | null>(null);
const KEY = 'kay-money.theme';
const MODES: Mode[] = ['light', 'dark', 'auto'];

function read(): { scheme: SchemeId; mode: Mode } {
  const fallback = { scheme: 'violet', mode: 'auto' } as const;
  try {
    const saved = JSON.parse(sessionStorage?.getItem(KEY) ?? 'null') as { scheme?: SchemeId; mode?: Mode } | null;
    return {
      scheme: saved?.scheme && saved.scheme in SCHEMES ? saved.scheme : fallback.scheme,
      mode: saved?.mode && MODES.includes(saved.mode) ? saved.mode : fallback.mode,
    };
  } catch {
    return fallback;
  }
}

/** Mixes a #RRGGBB color toward white. */
export function lighten(color: string, amount: number) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const channel = (at: number) => {
    const v = parseInt(color.slice(at, at + 2), 16);
    return Math.round(v + (255 - v) * amount)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/** Holds the chosen color scheme and light or dark mode, and remembers them on this device. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoice] = useState(read);
  const { scheme, mode } = choice;
  const isDark = mode === 'auto' ? system === 'dark' : mode === 'dark';
  const c = SCHEMES[scheme][isDark ? 'dark' : 'light'];

  const change = (next: typeof choice) => {
    setChoice(next);
    try {
      sessionStorage?.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked; the choice then lasts until the app closes.
    }
  };

  // Keyboards, share sheets and other system parts follow the choice too. The web build has no such setting.
  useEffect(() => {
    if (process.env.EXPO_OS !== 'web') Appearance.setColorScheme(mode === 'auto' ? 'unspecified' : mode);
  }, [mode]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.background).catch(() => {});
  }, [c.background]);

  const value: Theme = {
    c,
    dark: isDark,
    scheme,
    mode,
    setScheme: (next) => change({ scheme: next, mode }),
    setMode: (next) => change({ scheme, mode: next }),
    tone: (color) => (isDark ? lighten(color, 0.25) : color),
  };
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme() {
  const theme = use(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside ThemeProvider');
  return theme;
}

/** Like StyleSheet.create, for styles that depend on the theme. Returns a hook; each palette's styles are built once. */
export function makeStyles<T>(build: (c: Palette) => T) {
  const built = new WeakMap<Palette, T>();
  return function useStyles(): T {
    const { c } = useTheme();
    let styles = built.get(c);
    if (!styles) {
      styles = build(c);
      built.set(c, styles);
    }
    return styles;
  };
}
