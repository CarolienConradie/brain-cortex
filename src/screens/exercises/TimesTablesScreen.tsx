import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../types';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../constants/theme';
import ProgressBar from '../../components/ProgressBar';
import { useFactMasteryStore } from '../../store/factMasteryStore';
import { useProgressStore } from '../../store/progressStore';
import {
  MAX_TABLE,
  MasteryState,
  allFacts,
  factKey,
  masteryOf,
  masterySummary,
} from '../../utils/factMastery';
import { getProgression } from '../../utils/engines/progressions';
import { levelToLegacyDifficulty } from '../../utils/engines/levelSpec';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * The 12 x 12 mastery grid, the answer to "do I know my times tables yet?".
 *
 * Every cell is one fact, coloured by how well it's known. The grid is
 * symmetric because facts are stored unordered: knowing 7 x 8 is knowing
 * 8 x 7, so both cells show the same state.
 */

const STATE_COLOR: Record<MasteryState, string> = {
  unseen: Colors.surfaceAlt,
  shaky: Colors.errorLight,
  learning: Colors.warningLight,
  strong: Colors.accentLight,
  mastered: Colors.successLight,
};

const STATE_TEXT: Record<MasteryState, string> = {
  unseen: Colors.textMuted,
  shaky: Colors.errorText,
  learning: Colors.warningText,
  strong: Colors.accentText,
  mastered: Colors.successText,
};

const STATE_LABEL: Record<MasteryState, string> = {
  unseen: 'Not tried',
  shaky: 'Missed it',
  learning: 'Learning',
  strong: 'Solid',
  mastered: 'Instant',
};

const LEGEND_ORDER: MasteryState[] = ['mastered', 'strong', 'learning', 'shaky', 'unseen'];

export default function TimesTablesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { width } = useWindowDimensions();
  const stats = useFactMasteryStore((s) => s.stats);
  const exerciseLevels = useProgressStore((s) => s.exerciseLevels);

  const summary = useMemo(() => masterySummary(allFacts(), stats), [stats]);
  const totalFacts = allFacts().length;
  const mastered = summary.mastered;

  // Grid sizing: 13 columns (a header column plus 1-12) inside the padded card.
  const gridWidth = Math.min(width, 520) - Spacing.md * 4;
  const cell = Math.floor(gridWidth / (MAX_TABLE + 1));

  const currentLevel = exerciseLevels['times-tables']?.currentLevel ?? 1;

  const handlePractice = () => {
    const progression = getProgression('times-tables');
    if (!progression) return;
    navigation.navigate('ExerciseGame', {
      exerciseType: 'times-tables',
      difficulty: levelToLegacyDifficulty(progression, currentLevel),
      level: currentLevel,
      source: 'train',
    });
  };

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.xl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Times Tables</Text>
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryNumber}>
          {mastered}
          <Text style={styles.summaryDenominator}> / {totalFacts}</Text>
        </Text>
        <Text style={styles.summaryLabel}>facts you can recall instantly</Text>
        <ProgressBar progress={totalFacts === 0 ? 0 : mastered / totalFacts} />
        <Text style={styles.summaryHint}>
          {summary.unseen > 0
            ? `${summary.unseen} you haven't met yet · ${summary.shaky} to shore up`
            : summary.shaky > 0
              ? `${summary.shaky} to shore up · ${summary.learning} still bedding in`
              : 'Every fact has been practised. Keep them warm.'}
        </Text>
      </View>

      <View style={styles.gridCard}>
        <View style={styles.gridRow}>
          <View style={[styles.cell, { width: cell, height: cell }]} />
          {range(MAX_TABLE).map((b) => (
            <View key={b} style={[styles.cell, { width: cell, height: cell }]}>
              <Text style={[styles.axisText, { fontSize: cell * 0.38 }]}>{b}</Text>
            </View>
          ))}
        </View>

        {range(MAX_TABLE).map((a) => (
          <View key={a} style={styles.gridRow}>
            <View style={[styles.cell, { width: cell, height: cell }]}>
              <Text style={[styles.axisText, { fontSize: cell * 0.38 }]}>{a}</Text>
            </View>
            {range(MAX_TABLE).map((b) => {
              const key = factKey(a, b);
              // Window scales with the fact: 12 x 12 fairly gets longer than 2 x 3.
              const state = masteryOf(stats[key], key);
              return (
                <View
                  key={b}
                  style={[
                    styles.cell,
                    styles.factCell,
                    { width: cell, height: cell, backgroundColor: STATE_COLOR[state] },
                  ]}
                  accessibilityLabel={`${a} times ${b}: ${STATE_LABEL[state]}`}
                >
                  <Text
                    style={[styles.factText, { color: STATE_TEXT[state], fontSize: cell * 0.32 }]}
                  >
                    {a * b}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        {LEGEND_ORDER.map((state) => (
          <View key={state} style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: STATE_COLOR[state] }]} />
            <Text style={styles.legendText}>
              {STATE_LABEL[state]} · {summary[state]}
            </Text>
          </View>
        ))}
      </View>

      <TouchableOpacity style={styles.cta} onPress={handlePractice} activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Practise your weak facts at level ${currentLevel}`}>
        <Text style={styles.ctaText}>Practise my weak facts</Text>
        <Text style={styles.ctaSub}>Level {currentLevel} · picks what you need most</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i + 1);
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.md, gap: Spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontSize: 26, lineHeight: 28, color: Colors.text, marginTop: -4 },
  title: { fontSize: FontSize.xxl, fontWeight: FontWeight.bold, color: Colors.text },

  summaryCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
    ...Shadow.sm,
  },
  summaryNumber: { fontSize: 40, fontWeight: FontWeight.bold, color: Colors.primaryText },
  summaryDenominator: { fontSize: FontSize.xl, color: Colors.textMuted },
  summaryLabel: { fontSize: FontSize.md, color: Colors.textSecondary },
  summaryHint: { fontSize: FontSize.sm, color: Colors.textMuted },

  gridCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.sm,
    alignItems: 'center',
    ...Shadow.sm,
  },
  gridRow: { flexDirection: 'row' },
  cell: { alignItems: 'center', justifyContent: 'center' },
  factCell: { borderRadius: 4, borderWidth: 1, borderColor: Colors.surface },
  axisText: { fontWeight: FontWeight.bold, color: Colors.textMuted },
  factText: { fontWeight: FontWeight.semibold },

  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 14, height: 14, borderRadius: 4 },
  legendText: { fontSize: FontSize.xs, color: Colors.textSecondary },

  cta: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 2,
    ...Shadow.md,
  },
  ctaText: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.white },
  ctaSub: { fontSize: FontSize.sm, color: 'rgba(255,255,255,0.9)' },
});
