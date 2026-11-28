// World Pub — Design System
// Dark mode premium theme

export const Colors = {
  // Backgrounds
  bg:        '#0F0F13',
  bgCard:    '#1A1A24',
  bgElevated:'#13131C',
  bgInput:   '#13131C',
  bgGlass:   'rgba(255,255,255,0.05)',

  // Primary gradient stops
  primary:   '#7B3FE4',
  primaryEnd:'#C850C0',
  primaryGlow:'rgba(123,63,228,0.35)',

  // Accent
  gold:      '#F5A623',
  goldGlow:  'rgba(245,166,35,0.25)',
  neon:      '#B06EFF',
  blue:      '#3B82F6',

  // Text
  textPrimary:  '#F0F0F5',
  textSecondary:'#9090A8',
  textMuted:    '#5A5A72',

  // Status
  success: '#5DCAA5',
  warning: '#EF9F27',
  error:   '#F09595',

  // Borders
  border:       '#2A2A3C',
  borderActive: 'rgba(123,63,228,0.6)',

  // Tabs
  tabBg:    '#13131C',
  tabBorder:'#2A2A3C',
} as const;

export const Gradients = {
  primary:   ['#7B3FE4', '#C850C0'] as const,
  gold:      ['#F5A623', '#E8890C'] as const,
  dark:      ['#1A1A24', '#0A0A0F'] as const,
  card:      ['#1E1E2E', '#13131A'] as const,
  neon:      ['#7B3FE4', '#3B82F6'] as const,
} as const;

export const Radius = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
  full: 999,
} as const;

export const Space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const FontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 22,
  xxl: 28,
  hero: 36,
} as const;
