import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../../constants/theme';
import { SPOKES, SPOKE_LABELS } from '../../../utils/engines/ufov';

/**
 * Answering a Useful Field of View trial: what was at fixation, and — when the
 * level includes a peripheral target — which direction it was in.
 *
 * The direction picker is a ring rather than a list, because the answer is
 * spatial. Reading "upper left" off a menu makes the player translate a
 * remembered position into words; tapping the position keeps the response in
 * the same format as the question.
 */

const VEHICLES = [
  { key: 'car', glyph: '🚗', label: 'Car' },
  { key: 'truck', glyph: '🚚', label: 'Truck' },
];

export default function UfovAnswer({
  askPeripheral,
  onAnswer,
  disabled,
}: {
  askPeripheral: boolean;
  /** Receives "car" or "car,3". */
  onAnswer: (answer: string) => void;
  disabled?: boolean;
}) {
  const [centre, setCentre] = useState<string | null>(null);

  const pickCentre = (key: string) => {
    if (!askPeripheral) {
      onAnswer(key);
      return;
    }
    setCentre(key);
  };

  const pickDirection = (spoke: number) => {
    if (centre == null) return;
    onAnswer(`${centre},${spoke}`);
  };

  const ring = 210;
  const dot = 46;
  const radius = ring / 2;

  return (
    <View style={styles.wrap}>
      <Text style={styles.step}>
        {centre == null ? 'What was in the middle?' : 'Where was the other one?'}
      </Text>

      {centre == null ? (
        <View style={styles.vehicleRow}>
          {VEHICLES.map((v) => (
            <TouchableOpacity
              key={v.key}
              style={[styles.vehicle, disabled && styles.dim]}
              onPress={() => pickCentre(v.key)}
              disabled={disabled}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={v.label}
            >
              <Text style={styles.vehicleGlyph}>{v.glyph}</Text>
              <Text style={styles.vehicleLabel}>{v.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <View style={[styles.ring, { width: ring, height: ring }]}>
          <View style={styles.ringCentre}>
            <Text style={styles.ringCentreGlyph}>
              {VEHICLES.find((v) => v.key === centre)?.glyph}
            </Text>
          </View>
          {Array.from({ length: SPOKES }, (_, i) => {
            const theta = (i / SPOKES) * 2 * Math.PI - Math.PI / 2;
            const usable = radius - dot / 2;
            return (
              <TouchableOpacity
                key={i}
                style={[
                  styles.dot,
                  {
                    width: dot,
                    height: dot,
                    left: radius + Math.cos(theta) * usable - dot / 2,
                    top: radius + Math.sin(theta) * usable - dot / 2,
                  },
                  disabled && styles.dim,
                ]}
                onPress={() => pickDirection(i)}
                disabled={disabled}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={SPOKE_LABELS[i]}
              >
                <Text style={styles.dotArrow}>{ARROWS[i]}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.md },
  step: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  dim: { opacity: 0.5 },

  vehicleRow: { flexDirection: 'row', gap: Spacing.md },
  vehicle: {
    width: 132,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 2,
    borderColor: Colors.border,
    ...Shadow.sm,
  },
  vehicleGlyph: { fontSize: 40 },
  vehicleLabel: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.text },

  ring: { alignSelf: 'center' },
  ringCentre: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    transform: [{ translateX: -22 }, { translateY: -22 }],
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceAlt,
  },
  ringCentreGlyph: { fontSize: 22 },
  dot: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.primaryLight,
    ...Shadow.sm,
  },
  dotArrow: { fontSize: 20, color: Colors.primaryDark, fontWeight: FontWeight.bold },
});
