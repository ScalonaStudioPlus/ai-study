/**
 * Duolingo-inspired Design System
 * Colors sourced from https://design.duolingo.com/identity/color
 * Typography substitute: Nunito (official substitute for Feather Bold & DIN Next Rounded)
 */

export const Colors = {
  // ── Core Brand ──
  featherGreen: '#58CC02',
  featherGreenDark: '#58A700', // darker shade for button shadows
  featherGreenLight: '#89E219',
  maskGreen: '#89E219',

  // ── Secondary ──
  macaw: '#1CB0F6',
  macawDark: '#1899D6',
  cardinal: '#FF4B4B',
  cardinalDark: '#EA2B2B',
  bee: '#FFC800',
  beeDark: '#E6B400',
  fox: '#FF9600',
  foxDark: '#E08600',
  beetle: '#CE82FF',
  beetleDark: '#B366E0',
  humpback: '#2B70C9',
  humpbackDark: '#2358A8',

  // ── Neutrals ──
  eel: '#4B4B4B',
  wolf: '#777777',
  hare: '#AFAFAF',
  swan: '#E5E5E5',
  polar: '#F7F7F7',
  snow: '#FFFFFF',

  // ── Semantic ──
  primary: '#58CC02',
  primaryDark: '#58A700',
  primaryLight: '#89E219',
  secondary: '#1CB0F6',
  secondaryDark: '#1899D6',
  success: '#58CC02',
  successDark: '#58A700',
  warning: '#FF9600',
  warningDark: '#E08600',
  error: '#FF4B4B',
  errorDark: '#EA2B2B',
  accent: '#CE82FF',
  accentDark: '#B366E0',

  // ── Text ──
  textPrimary: '#4B4B4B',
  textSecondary: '#777777',
  textTertiary: '#AFAFAF',
  textOnColor: '#FFFFFF',

  // ── Surfaces ──
  background: '#FFFFFF',
  backgroundAlt: '#F7F7F7',
  surface: '#FFFFFF',
  surfaceBorder: '#E5E5E5',
  surfaceBorderStrong: '#D0D0D0',

  // ── Disabled ──
  disabledBg: '#E5E5E5',
  disabledText: '#AFAFAF',
  disabledShadow: '#D0D0D0',

  // ── FSRS Rating Buttons ──
  fsrsAgain: '#FF4B4B',
  fsrsAgainDark: '#EA2B2B',
  fsrsHard: '#FF9600',
  fsrsHardDark: '#E08600',
  fsrsGood: '#1CB0F6',
  fsrsGoodDark: '#1899D6',
  fsrsEasy: '#58CC02',
  fsrsEasyDark: '#58A700',

  // ── Gradients ──
  gradientPrimary: ['#58CC02', '#89E219'] as [string, string],
  gradientSecondary: ['#1CB0F6', '#2B70C9'] as [string, string],
  gradientAccent: ['#CE82FF', '#A855F7'] as [string, string],
  gradientSplash: ['#58CC02', '#1CB0F6', '#CE82FF'] as [string, string, string],
  gradientStudy: ['#58CC02', '#89E219'] as [string, string],

  // ── Legacy aliases (backward compat with existing screens) ──
  primary400: '#58CC02',
  primary500: '#58CC02',
  secondary400: '#1CB0F6',
  secondary500: '#1CB0F6',
  neutral200: '#E5E5E5',
  neutral300: '#AFAFAF',
  error500: '#FF4B4B',
  warning500: '#FF9600',
  success500: '#58CC02',
  surfaceDark3: '#E5E5E5',
  surfaceDark: '#F7F7F7',
  surfaceDark2: '#E5E5E5',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  button: 16,
  card: 20,
  pill: 9999,
  iconBox: 18,
  input: 12,
  full: 9999,
};

export const FontSize = {
  xs: 11,
  sm: 13,
  base: 15,
  md: 17,
  lg: 20,
  xl: 24,
  xxl: 28,
  display: 36,
};

export const FontWeight = {
  regular: '400' as const,
  medium: '600' as const,
  semibold: '700' as const,
  bold: '800' as const,
  extrabold: '800' as const,
};

export type ThemeMode = 'light' | 'dark';

export interface AppTheme {
  mode: ThemeMode;
  background: string;
  background2: string;
  surface: string;
  surfaceBorder: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  tabBar: string;
  tabBarBorder: string;
}

export const lightTheme: AppTheme = {
  mode: 'light',
  background: Colors.snow,
  background2: Colors.polar,
  surface: Colors.snow,
  surfaceBorder: Colors.swan,
  text: Colors.eel,
  textSecondary: Colors.wolf,
  textMuted: Colors.hare,
  tabBar: Colors.snow,
  tabBarBorder: Colors.swan,
};

export const darkTheme: AppTheme = lightTheme; // Duolingo is light-first; dark not used
