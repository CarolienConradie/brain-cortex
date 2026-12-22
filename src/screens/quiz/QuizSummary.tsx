import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CognitiveDomain } from '../../types';
import { Colors, DomainText, FontSize, FontWeight, Spacing } from '../../constants/theme';
import { DOMAIN_META } from '../../constants/domains';
import PrimaryButton from '../../components/PrimaryButton';

export interface QuizSummaryRow {
  domain: CognitiveDomain;
  value: string;
  /** Small print after the value, e.g. "/100". */
  unit?: string;
  detail: React.ReactNode;
}

/** How each skill went, one row per domain. */
export default function QuizSummary({
  emoji, title, body, rows, doneLabel, onDone,
}: {
  emoji: string;
  title: string;
  body: string;
  rows: QuizSummaryRow[];
  doneLabel: string;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
      ]}
    >
      <Text style={styles.emoji}>{emoji}</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>

      <View style={styles.list}>
        {rows.map(({ domain, value, unit, detail }) => (
          <View key={domain} style={styles.row}>
            <Text style={styles.icon}>{DOMAIN_META[domain].icon}</Text>
            <View style={{ flex: 1 }}>
              <View style={styles.rowTop}>
                <Text style={styles.label}>{DOMAIN_META[domain].label}</Text>
                <Text style={[styles.value, { color: DomainText[domain] }]}>
                  {value}
                  {unit && <Text style={styles.unit}>{unit}</Text>}
                </Text>
              </View>
              {detail}
            </View>
          </View>
        ))}
      </View>

      <PrimaryButton
        label={doneLabel}
        onPress={onDone}
        variant="primary"
        style={{ marginTop: Spacing.xl }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.lg },
  emoji: { fontSize: 64, textAlign: 'center', marginBottom: Spacing.sm },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  body: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: Spacing.xl,
  },
  list: { gap: Spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  icon: { fontSize: 28 },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  label: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  value: { fontSize: FontSize.xl, fontWeight: FontWeight.extrabold },
  unit: { fontSize: FontSize.xs, fontWeight: FontWeight.medium, color: Colors.textMuted },
});
