/**
 * Pastel study-planner theme. Light-only palette inspired by soft lavender,
 * pink and peach gradients. Deep purple is the primary action color.
 */

import '@/global.css';

import { Platform } from 'react-native';

/** Core palette — pastel surfaces with a deep purple primary. */
export const Palette = {
  // Page & surfaces
  backgroundTop: '#F3EFFF',
  backgroundBottom: '#FDEEF6',
  surface: '#FFFFFF',
  surfaceMuted: '#F6F4FF',
  surfaceLavender: '#EFEAFE',
  surfacePink: '#FDEDF5',
  surfacePeach: '#FFF1E6',
  surfaceMint: '#EAF6F1',

  // Primary / accents
  primary: '#6C4CF1',
  primaryDeep: '#4B25E8',
  primarySoft: '#C9BEFB',
  primaryTint: '#EDE8FF',
  pink: '#F58FC4',
  pinkSoft: '#FCE1EF',
  peach: '#FFB37B',
  peachSoft: '#FFE7D6',
  mint: '#63C9A8',
  mintSoft: '#DDF3EA',
  sky: '#7BB8FF',
  skySoft: '#E3F0FF',

  // Text
  ink: '#2A2540',
  inkSoft: '#5C5872',
  muted: '#8D89A0',
  onPrimary: '#FFFFFF',
  border: '#EDE9F7',
} as const;

/** Gradients (start → end) for helper components. */
export const Gradients = {
  page: [Palette.backgroundTop, Palette.backgroundBottom] as const,
  primary: ['#7C5CFF', '#B15CF0'] as const,
  pink: ['#F58FC4', '#FFB3D9'] as const,
  peach: ['#FFB37B', '#FFC79B'] as const,
  lavender: ['#8E7BFF', '#B79BFF'] as const,
} as const;

/** Soft elevation used on cards. */
export const CardShadow = {
  shadowColor: '#8A78C8',
  shadowOpacity: 0.16,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 10 },
  elevation: 6,
} as const;

export const Colors = {
  light: {
    text: Palette.ink,
    background: Palette.backgroundTop,
    backgroundElement: Palette.surfaceMuted,
    backgroundSelected: Palette.primaryTint,
    textSecondary: Palette.inkSoft,
  },
  dark: {
    text: Palette.ink,
    background: Palette.backgroundTop,
    backgroundElement: Palette.surfaceMuted,
    backgroundSelected: Palette.primaryTint,
    textSecondary: Palette.inkSoft,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
