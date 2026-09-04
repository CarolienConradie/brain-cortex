import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, FontWeight, Spacing, Radius, Shadow } from '../../../constants/theme';

export default function ChoiceAnswer({
  choices,
  onPick,
  disabled,
}: {
  choices: string[];
  onPick: (choice: string) => void;
  disabled?: boolean;
}) {
  // Sentence-fix and analogies hand us full-sentence choices that don't fit on
  // a single line of a half-width tile. We pick a per-choice font size based on
  // length so short answers stay big and bold, while long ones get smaller and
  // can wrap to up to 3 lines. We also grow the tile vertically (minHeight,
  // not fixed height) so the longest choice in the set decides the row height.
  const longestLen = choices.reduce((m, c) => Math.max(m, c.length), 0);
  const sizeForLen = (len: number) =>
    len > 36 ? 13 :
    len > 24 ? 15 :
    len > 16 ? 18 :
    len > 10 ? 22 :
    26;
  const isWordy = longestLen > 16;
  return (
    <View style={styles.grid}>
      {choices.map((c, i) => (
        <TouchableOpacity
          key={`${c}-${i}`}
          style={[
            styles.choice,
            isWordy && styles.choiceWordy,
            disabled && styles.choiceDisabled,
          ]}
          onPress={() => onPick(c)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`Answer ${i + 1} of ${choices.length}: ${c}`}
          accessibilityState={{ disabled: Boolean(disabled) }}
          activeOpacity={0.8}
        >
          <Text
            style={[styles.choiceText, { fontSize: sizeForLen(c.length) }]}
            numberOfLines={isWordy ? 3 : 1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
          >
            {c}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, justifyContent: 'center' },
  choice: {
    width: '47%',
    minHeight: 66,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.sm,
  },
  choiceWordy: { minHeight: 96 },
  choiceDisabled: { opacity: 0.5 },
  choiceText: {
    fontSize: 26,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    textAlign: 'center',
  },
});
