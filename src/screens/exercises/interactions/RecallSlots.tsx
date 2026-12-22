import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Spacing, Radius } from '../../../constants/theme';

/** The row of boxes a recalled sequence fills in, one per symbol. */
export default function RecallSlots({
  length,
  filled,
  symbolColors,
}: {
  length: number;
  /** Symbols tapped so far, in order. */
  filled: string[];
  symbolColors?: Record<string, string>;
}) {
  return (
    <View style={styles.row}>
      {Array.from({ length }, (_, i) => {
        const symbol = filled[i] ?? '';
        const color = symbolColors?.[symbol];
        return (
          <View key={i} style={styles.slot}>
            <Text style={[styles.symbol, color ? { color } : null]}>{symbol}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  slot: {
    width: 54,
    height: 54,
    borderRadius: Radius.md,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: { fontSize: 26 },
});
