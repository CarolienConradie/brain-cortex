import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../../constants/theme';
import UfovDisplay from './UfovDisplay';
import type { UfovDistractor } from '../../../utils/engines/ufov';

/**
 * The screen shown before a question that has something to study first.
 *
 * Two exercises use it and they have nothing in common beyond the timing slot:
 * a memory sequence displays symbols to hold, while Wide Vision runs a
 * fixation → flash → mask sequence you are explicitly told *not* to scan.
 * Keeping both inline in the game screen meant a reader had to untangle which
 * branch belonged to which exercise before either made sense.
 */

export function MemoryStudy({
  sequence,
  symbolColors,
}: {
  sequence: string[];
  /** Per-symbol colour, on levels that use it as a redundant cue. */
  symbolColors?: Record<string, string>;
}) {
  return (
    <View style={styles.area}>
      <Text style={styles.label}>🧠 Memorize the sequence</Text>
      <View style={styles.row}>
        {sequence.map((s, i) => (
          <View key={i} style={styles.symbolWrap}>
            <Text style={[styles.symbol, symbolColors?.[s] ? { color: symbolColors[s] } : null]}>
              {s}
            </Text>
          </View>
        ))}
      </View>
      <Text style={styles.hint}>Tap them back in order next</Text>
    </View>
  );
}

export function UfovStudy({
  centre,
  peripheral,
  eccentricity,
  distractors,
  exposureMs,
  size,
}: {
  centre: string;
  peripheral: number | null;
  eccentricity: number;
  distractors: UfovDistractor[];
  exposureMs: number;
  size: number;
}) {
  return (
    <View style={styles.area}>
      <Text style={styles.label}>👁️ Eyes on the cross</Text>
      <UfovDisplay
        centre={centre}
        peripheral={peripheral}
        eccentricity={eccentricity}
        distractors={distractors}
        exposureMs={exposureMs}
        size={size}
      />
      {/* The instruction is the task: scanning defeats the measurement. */}
      <Text style={styles.hint}>Don&apos;t look around — let it come to you</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.md },
  label: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'center' },
  symbolWrap: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 2,
    borderColor: Colors.border,
    ...Shadow.sm,
  },
  symbol: { fontSize: 30 },
  hint: { marginTop: Spacing.lg, fontSize: FontSize.sm, color: Colors.textMuted },
});
