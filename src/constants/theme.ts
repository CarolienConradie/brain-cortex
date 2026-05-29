export const Colors = {
  background: '#F8F9FB',
  surface: '#FFFFFF',
  surfaceAlt: '#F2F4F8',
  primary: '#6C63FF',
  primaryLight: '#EAE8FF',
  primaryDark: '#4B44CC',
  accent: '#43C6AC',
  accentLight: '#E6F7F4',
  text: '#1A1D23',
  textSecondary: '#6B7280',
  textMuted: '#A0AAB4',
  border: '#E8ECF0',
  success: '#34C759',
  successLight: '#E8F8EE',
  warning: '#FF9F0A',
  warningLight: '#FFF4E0',
  error: '#FF3B30',
  errorLight: '#FFE8E7',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.4)',
  cardShadow: 'rgba(108, 99, 255, 0.08)',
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
