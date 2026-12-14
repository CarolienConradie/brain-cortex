import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  applyThemePreference,
  isThemePreference,
  THEME_PREFERENCE_KEY,
} from './constants/appearance';
import { initReducedMotion } from './utils/motion';

/**
 * Settles light or dark before the app's modules load. Every screen builds its
 * StyleSheet from `Colors` at import time, so `App` is required only after the
 * saved preference has been applied. It also reads the Reduce Motion setting
 * so the first screen's animations already respect it. Nothing here may
 * import the theme.
 */
export default function Bootstrap() {
  const [App, setApp] = useState<React.ComponentType | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      AsyncStorage.getItem(THEME_PREFERENCE_KEY).catch(() => null),
      initReducedMotion(),
    ]).then(([saved]) => {
      if (isThemePreference(saved)) applyThemePreference(saved);
      const loaded = require('../App').default as React.ComponentType;
      if (!cancelled) setApp(() => loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return App ? <App /> : null;
}
