/** The colors one screen is drawn with. Screens read them from `useTheme`, never from here directly. */
export type Palette = {
  /** The scheme's own color: buttons, chart lines, selected things. */
  accent: string;
  /** Text and icons on top of `accent`. */
  onAccent: string;
  /** The quieter partner of `accent`, for last month's line and similar comparisons. */
  second: string;
  ink: string;
  textSecondary: string;
  background: string;
  card: string;
  border: string;
  /** Tinted fill behind icons, pressed rows and the selected tab. */
  soft: string;
  /** Empty part of bars, switches and segmented controls. */
  track: string;
  positive: string;
  /** Over budget, errors and actions that remove something. */
  warning: string;
};

export type SchemeId = 'violet' | 'blue' | 'green' | 'berry';
export type Mode = 'light' | 'dark' | 'auto';

const light = { onAccent: '#FFFFFF', card: '#FFFFFF', positive: '#1F7A3F', warning: '#B93C0A' };
const dark = { positive: '#74D69A', warning: '#FF9A66' };

/** Every pair of text and background here has a contrast of at least 4.5 to 1. */
export const SCHEMES: Record<SchemeId, { name: string; light: Palette; dark: Palette }> = {
  violet: {
    name: 'Violet',
    light: { ...light, accent: '#5742D6', second: '#A79BEA', ink: '#1C1836', textSecondary: '#625E7C', border: '#EAE8F4', track: '#E7E4F5', background: '#F3F2FA', soft: '#E9E5FC' },
    dark: { ...dark, accent: '#A597FF', onAccent: '#17132B', second: '#7568C4', ink: '#F1EFFB', textSecondary: '#ADA8C6', border: '#35314A', track: '#373350', background: '#131120', card: '#1F1C30', soft: '#302A52' },
  },
  blue: {
    name: 'Blue',
    light: { ...light, accent: '#1D5FD1', second: '#8DB4EE', ink: '#12203A', textSecondary: '#566379', border: '#E4EAF3', track: '#DFE7F3', background: '#F0F4FA', soft: '#DCE8FC' },
    dark: { ...dark, accent: '#7DB0FF', onAccent: '#0B1A33', second: '#4F7ABD', ink: '#ECF2FC', textSecondary: '#A3B1C8', border: '#2A3549', track: '#2C384E', background: '#0E141F', card: '#19212F', soft: '#22365A' },
  },
  green: {
    name: 'Green',
    light: { ...light, accent: '#0F6B4F', second: '#7DBBA3', ink: '#10261E', textSecondary: '#53665E', border: '#E2EBE6', track: '#DCE8E2', background: '#EFF5F2', soft: '#D5EBE2' },
    dark: { ...dark, accent: '#6FD3AE', onAccent: '#06281C', second: '#45907A', ink: '#EAF5F0', textSecondary: '#A0B5AC', border: '#283A33', track: '#2A3D36', background: '#0D1613', card: '#17231E', soft: '#1D4235' },
  },
  berry: {
    name: 'Berry',
    light: { ...light, accent: '#B02A6B', second: '#E091B6', ink: '#2E1221', textSecondary: '#75586A', border: '#F3E6ED', track: '#F1E1E9', background: '#FAF2F6', soft: '#FBDFEB' },
    dark: { ...dark, accent: '#FF8FBE', onAccent: '#3A0A22', second: '#AD6289', ink: '#FBEEF4', textSecondary: '#C4A6B5', border: '#43293A', track: '#462C3C', background: '#1A0F16', card: '#291A23', soft: '#54263D' },
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const Radius = {
  sm: 14,
  md: 18,
  lg: 24,
  pill: 999,
} as const;

/** The floating tab bar's height and its distance from the screen edges. */
export const TAB_BAR = { height: 66, inset: 16 } as const;
