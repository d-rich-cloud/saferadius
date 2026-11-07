export const palette = {
  slate950: '#0B1220',
  slate900: '#111827',
  slate800: '#1F2937',
  slate700: '#334155',
  slate500: '#64748B',
  slate300: '#CBD5E1',
  slate100: '#F1F5F9',
  white: '#FFFFFF',
  teal600: '#0F766E',
  teal500: '#14B8A6',
  teal100: '#CCFBF1',
  amber600: '#D97706',
  red600: '#DC2626',
  red500: '#EF4444',
} as const;

export const colors = {
  light: {
    text: palette.slate900,
    textSecondary: palette.slate500,
    background: palette.slate100,
    surface: palette.white,
    border: palette.slate300,
    tint: palette.teal600,
    danger: palette.red600,
    warning: palette.amber600,
    radiusFill: 'rgba(15, 118, 110, 0.18)',
    radiusStroke: palette.teal600,
    overlay: 'rgba(11, 18, 32, 0.55)',
  },
  dark: {
    text: palette.slate100,
    textSecondary: palette.slate300,
    background: palette.slate950,
    surface: palette.slate900,
    border: palette.slate700,
    tint: palette.teal500,
    danger: palette.red500,
    warning: palette.amber600,
    radiusFill: 'rgba(20, 184, 166, 0.22)',
    radiusStroke: palette.teal500,
    overlay: 'rgba(0, 0, 0, 0.65)',
  },
  /** High-contrast night mode: dim, red-shifted for low-light field use. */
  night: {
    text: '#FFCDD2',
    textSecondary: '#E57373',
    background: '#1A0A0A',
    surface: '#2A1010',
    border: '#5D1A1A',
    tint: '#EF5350',
    danger: '#FF1744',
    warning: '#FF8A65',
    radiusFill: 'rgba(239, 83, 80, 0.18)',
    radiusStroke: '#EF5350',
    overlay: 'rgba(20, 0, 0, 0.72)',
  },
} as const;

export type ColorSchemeName = keyof typeof colors;
export type ThemeColors = (typeof colors)[ColorSchemeName];
