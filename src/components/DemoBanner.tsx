import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, FontSize, FontWeight, Spacing } from '../constants/theme';
import { DEMO_BANNER_TEXT } from '../config/appMode';

/**
 * The strip across the top of the public demo build, so nobody mistakes the
 * seeded profile for a real account or expects their progress to follow them.
 * Rendered only when EXPO_PUBLIC_DEMO=1 (see App.tsx).
 */
export default function DemoBanner() {
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Text style={styles.text}>{DEMO_BANNER_TEXT}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: Colors.primaryDark,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  text: {
    color: Colors.white,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    textAlign: 'center',
  },
});
