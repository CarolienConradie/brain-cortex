import React from 'react';
import { View, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { Colors } from '../constants/theme';

const MAX_WIDTH = 480;

/**
 * On web wide screens, center the mobile-first app in a phone-width column so it
 * doesn't stretch full-bleed across a desktop. On native (or narrow web) it's a
 * transparent passthrough.
 */
export default function WebFrame({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();

  if (Platform.OS !== 'web' || width <= MAX_WIDTH) {
    return <>{children}</>;
  }

  return (
    <View style={styles.page}>
      <View style={styles.frame}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', backgroundColor: Colors.surfaceAlt },
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_WIDTH,
    backgroundColor: Colors.background,
    overflow: 'hidden',
    // Subtle "device" edges on desktop.
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
});
