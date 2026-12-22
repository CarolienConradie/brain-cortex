import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, FontSize, FontWeight, Spacing } from '../../constants/theme';
import PrimaryButton from '../../components/PrimaryButton';

/** What the quiz is for, and a way out of it, before the first question. */
export default function QuizIntro({
  emoji, title, body, startLabel, onStart, skipLabel, onSkip,
}: {
  emoji: string;
  title: string;
  body: string;
  startLabel: string;
  onStart: () => void;
  skipLabel: string;
  onSkip: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.content}>
        <Text style={styles.emoji}>{emoji}</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
        <View style={styles.actions}>
          <PrimaryButton label={startLabel} onPress={onStart} variant="primary" />
          <PrimaryButton
            label={skipLabel}
            onPress={onSkip}
            variant="ghost"
            style={{ marginTop: Spacing.sm }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: Spacing.xl, alignItems: 'center' },
  emoji: { fontSize: 72, marginBottom: Spacing.lg },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  body: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Spacing.xl,
  },
  actions: { alignSelf: 'stretch' },
});
