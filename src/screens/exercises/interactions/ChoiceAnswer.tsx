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
  return (
    <View style={styles.grid}>
      {choices.map((c, i) => (
        <TouchableOpacity
          key={`${c}-${i}`}
          style={[styles.choice, disabled && styles.choiceDisabled]}
          onPress={() => onPick(c)}
          disabled={disabled}
          activeOpacity={0.8}
        >
          <Text style={styles.choiceText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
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
    height: 66,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.sm,
  },
  choiceDisabled: { opacity: 0.5 },
  choiceText: { fontSize: 26, fontWeight: FontWeight.extrabold, color: Colors.text },
});
