import { activeScheme } from './appearance';

// Every text token below reaches WCAG AA (4.5:1) on background, surface and
// surfaceAlt in its own scheme. `*Text` tokens are for words; the bright
// success/warning/error/accent tokens are for fills, bars and dots only.
// `*Strong` tokens are fills that carry white text.
const light = {
  background: '#F8F9FB',
  surface: '#FFFFFF',
  surfaceAlt: '#F2F4F8',
  primary: '#5A51F0',
  primaryText: '#5A51F0',
  primaryLight: '#EAE8FF',
  primaryDark: '#4B44CC',
  accent: '#43C6AC',
  accentText: '#1D7A68',
  accentLight: '#E6F7F4',
  text: '#1A1D23',
  textSecondary: '#5F6672',
  textMuted: '#646C78',
  border: '#E8ECF0',
  success: '#34C759',
  successText: '#1D7A3A',
  successStrong: '#1D7A3A',
  successLight: '#E8F8EE',
  warning: '#FF9F0A',
  warningText: '#9A5800',
  warningStrong: '#9A5800',
  warningLight: '#FFF4E0',
  warningBorder: '#FED7AA',
  error: '#FF3B30',
  errorText: '#C62A1F',
  errorStrong: '#C62A1F',
  errorLight: '#FFE8E7',
  violet: '#7C3AED',
  violetText: '#6D28D9',
  violetLight: '#F3E8FF',
  violetBorder: '#B27CFF',
  star: '#F5A623',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.4)',
  cardShadow: 'rgba(90, 81, 240, 0.08)',
};

const dark: typeof light = {
  background: '#111318',
  surface: '#1A1D24',
  surfaceAlt: '#242832',
  primary: '#5A51F0',
  primaryText: '#A9A3FF',
  primaryLight: '#2B2856',
  primaryDark: '#C4C0FF',
  accent: '#43C6AC',
  accentText: '#5FD6BE',
  accentLight: '#163A34',
  text: '#ECEEF2',
  textSecondary: '#B4BBC6',
  textMuted: '#9AA2AE',
  border: '#2C313B',
  success: '#34C759',
  successText: '#5BD27C',
  successStrong: '#1D7A3A',
  successLight: '#173024',
  warning: '#FF9F0A',
  warningText: '#FFB547',
  warningStrong: '#9A5800',
  warningLight: '#3A2C12',
  warningBorder: '#6B4A1A',
  error: '#FF5A50',
  errorText: '#FF8A80',
  errorStrong: '#C62A1F',
  errorLight: '#3D1C1A',
  violet: '#7C3AED',
  violetText: '#C4A6FF',
  violetLight: '#2E2147',
  violetBorder: '#6D4BB0',
  star: '#F5A623',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.6)',
  cardShadow: 'rgba(0, 0, 0, 0.35)',
};

export const Colors = activeScheme() === 'dark' ? dark : light;

/**
 * Domain hues for words. The bright hues in `constants/domains.ts` stay on bars,
 * chips and fills; these darker (light mode) or lighter (dark mode) shades are
 * the ones that reach 4.5:1 as text. Keyed by CognitiveDomain.
 */
const domainTextLight = {
  speed: '#0062CC',
  memory: '#C23434',
  attention: '#1A7A73',
  reasoning: '#6D28D9',
  language: '#1D7A3A',
};

const domainTextDark: typeof domainTextLight = {
  speed: '#5AAEFF',
  memory: '#FF8F8F',
  attention: '#5FD9D0',
  reasoning: '#B794FF',
  language: '#5BD27C',
};

export const DomainText = activeScheme() === 'dark' ? domainTextDark : domainTextLight;

/** Achievement badge colours by rarity, from the active palette. */
export const RARITY_COLORS = {
  common: { bg: Colors.surfaceAlt, text: Colors.textSecondary, border: Colors.border },
  rare: { bg: Colors.primaryLight, text: Colors.primaryText, border: Colors.primary },
  epic: { bg: Colors.violetLight, text: Colors.violetText, border: Colors.violetBorder },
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
  xl: 24,
  full: 999,
};

export const FontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 24,
  xxxl: 30,
  display: 38,
};

export const FontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  extrabold: '800' as const,
};

export const Shadow = {
  sm: {
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 2,
  },
  md: {
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 4,
  },
  lg: {
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 24,
    elevation: 8,
  },
};
