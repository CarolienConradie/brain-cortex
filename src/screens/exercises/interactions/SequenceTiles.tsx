import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../../constants/theme';

export default function SequenceTiles({
  tiles,
  usedIndices,
  onTap,
  onUndo,
  disabled,
  symbolColors,
}: {
  tiles: string[];
  usedIndices: number[];
  onTap: (index: number) => void;
  onUndo: () => void;
  disabled?: boolean;
  /** Optional per-symbol colour, supplied by levels that opt into colour coding. */
  symbolColors?: Record<string, string>;
}) {
  const used = new Set(usedIndices);
  return (
    <View style={{ gap: Spacing.md }}>
      <View style={styles.grid}>
        {tiles.map((t, i) => {
          const isUsed = used.has(i);
          return (
            <TouchableOpacity
              key={i}
              style={[styles.tile, isUsed && styles.tileUsed, disabled && styles.tileDisabled]}
              onPress={() => onTap(i)}
              disabled={disabled || isUsed}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Symbol ${i + 1} of ${tiles.length}`}
              accessibilityState={{ disabled: Boolean(disabled) || isUsed, selected: isUsed }}
            >
              <Text
                style={[
                  styles.tileText,
                  symbolColors?.[t] ? { color: symbolColors[t] } : null,
                  isUsed && styles.tileTextUsed,
                ]}
              >
                {t}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity
        style={[styles.undo, (disabled || usedIndices.length === 0) && styles.undoDisabled]}
        accessibilityRole="button"
        accessibilityLabel="Undo last symbol"
        accessibilityState={{ disabled: Boolean(disabled) || usedIndices.length === 0 }}
        onPress={onUndo}
        disabled={disabled || usedIndices.length === 0}
        activeOpacity={0.8}
      >
        <Text style={styles.undoText}>↩ Undo</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'center' },
  tile: {
    width: 64,
    height: 64,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.sm,
  },
  tileUsed: { backgroundColor: Colors.surfaceAlt, borderColor: Colors.surfaceAlt },
  tileDisabled: { opacity: 0.5 },
  tileText: { fontSize: 30 },
  tileTextUsed: { opacity: 0.25 },
  undo: {
    alignSelf: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.full,
  },
  undoDisabled: { opacity: 0.4 },
  undoText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.textSecondary },
});
