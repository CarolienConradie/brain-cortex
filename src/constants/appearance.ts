import { Appearance } from 'react-native';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ColorScheme = 'light' | 'dark';

export const THEME_PREFERENCE_KEY = 'theme-preference';

function systemScheme(): ColorScheme {
  return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
}

let preference: ThemePreference = 'system';
let scheme: ColorScheme = systemScheme();

/**
 * Styles across the app are built once, at import time, from `Colors`. So the
 * scheme has to be settled before any screen module loads: `src/Bootstrap.tsx`
 * reads the saved preference, calls this, and only then loads the app.
 */
export function applyThemePreference(next: ThemePreference): void {
  preference = next;
  scheme = next === 'system' ? systemScheme() : next;
}

export function themePreference(): ThemePreference {
  return preference;
}

export function activeScheme(): ColorScheme {
  return scheme;
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}
