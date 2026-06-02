import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Difficulty, ExerciseCatalogItem, RootStackParamList } from '../../types';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../constants/theme';
import Card from '../../components/Card';
import ProgressBar from '../../components/ProgressBar';
import { TIME_LIMITS_MS } from '../../utils/scoringEngine';
import { assessDifficulty } from '../../utils/difficultyEngine';
import { useProgressStore } from '../../store/progressStore';
import { getEngine } from '../../utils/engines';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; color: string; bg: string; icon: string; description: string }
> = {
  easy:   { label: 'Easy',   color: Colors.success,  bg: Colors.successLight, icon: '🟢', description: `${TIME_LIMITS_MS.easy / 1000}s per question` },
  medium: { label: 'Medium', color: Colors.warning,  bg: Colors.warningLight, icon: '🟡', description: `${TIME_LIMITS_MS.medium / 1000}s per question` },
  hard:   { label: 'Hard',   color: Colors.error,    bg: Colors.errorLight,   icon: '🔴', description: `${TIME_LIMITS_MS.hard / 1000}s per question` },
};

const CATALOGUE: ExerciseCatalogItem[] = [
  {
    type: 'multiplication',
    title: 'Times Tables',
    description: 'Race against the clock to answer multiplication questions. Fast answers earn bonus points.',
    icon: '✖️',
    category: 'logic',
    available: true,
  },
];

const COMING_SOON = [
  { icon: '🧠', title: 'Memory Grid', description: 'Recall a growing grid of items in order.' },
  { icon: '🔤', title: 'Word Scramble', description: 'Unscramble words as fast as you can.' },
  { icon: '🎯', title: 'Focus Dots', description: 'Track and tap the moving target.' },
];

export default function ExerciseListScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { sessionHistory, domains } = useProgressStore();
  // This screen offers the multiplication exercise → assess against its domain.
  const domain = getEngine('multiplication').meta.domain;
  const domainHistory = sessionHistory.filter((r) => r.domain === domain);
  const assessment = assessDifficulty(domainHistory, domains[domain].adaptiveDifficulty);
  const hasData = assessment.metrics.sessionCount >= 2;

  const handleStart = (difficulty: Difficulty) => {
    navigation.navigate('ExerciseGame', { difficulty, exerciseType: 'multiplication' });
  };

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Train</Text>
        <Text style={styles.subtitle}>10 questions · 3 difficulty levels</Text>
      </View>

      {/* Available exercises */}
      {CATALOGUE.map((item) => (
        <Card key={item.type} variant="elevated" style={styles.exerciseCard} padding="lg">
          <View style={styles.exerciseHeader}>
            <View style={styles.iconBadge}>
              <Text style={{ fontSize: 28 }}>{item.icon}</Text>
            </View>
            <View style={styles.exerciseMeta}>
              <Text style={styles.exerciseTitle}>{item.title}</Text>
              <View style={styles.categoryTag}>
                <Text style={styles.categoryText}>{item.category}</Text>
              </View>
            </View>
          </View>

          <Text style={styles.exerciseDesc}>{item.description}</Text>

          <View style={styles.statsRow}>
            <StatChip icon="❓" label="10 questions" />
            <StatChip icon="⏱" label="Timed" />
            <StatChip icon="⚡" label="XP reward" />
          </View>

          {/* Adaptive recommendation card */}
          {hasData && (
            <View style={styles.recommendCard}>
              <View style={styles.recommendHeader}>
                <Text style={styles.recommendTitle}>AI Recommendation</Text>
                <View style={[styles.adaptiveBadge, { backgroundColor: DIFFICULTY_META[assessment.recommendedDifficulty].bg }]}>
                  <Text style={[styles.adaptiveBadgeText, { color: DIFFICULTY_META[assessment.recommendedDifficulty].color }]}>
                    {DIFFICULTY_META[assessment.recommendedDifficulty].label}
                  </Text>
                </View>
              </View>
              <Text style={styles.encouragement}>{assessment.encouragement}</Text>
              <View style={styles.readinessRow}>
                <Text style={styles.readinessLabel}>Readiness</Text>
                <Text style={styles.readinessPct}>{Math.round(assessment.readinessScore * 100)}%</Text>
              </View>
              <ProgressBar
                progress={assessment.readinessScore}
                color={Colors.primary}
                trackColor={Colors.primaryLight}
                height={6}
              />
              <Text style={styles.recommendFootnote}>
                Based on your last {assessment.metrics.sessionCount} session{assessment.metrics.sessionCount !== 1 ? 's' : ''}
              </Text>
            </View>
          )}

          <Text style={styles.difficultyLabel}>Choose difficulty</Text>

          <View style={styles.difficultyRow}>
            {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => {
              const meta = DIFFICULTY_META[d];
              const isRecommended = hasData && assessment.recommendedDifficulty === d;
              return (
                <TouchableOpacity
                  key={d}
                  style={[
                    styles.difficultyBtn,
                    { backgroundColor: meta.bg },
                    isRecommended && styles.difficultyBtnRecommended,
                  ]}
                  onPress={() => handleStart(d)}
                  activeOpacity={0.75}
                >
                  {isRecommended && (
                    <View style={styles.recommendedBadge}>
                      <Text style={styles.recommendedBadgeText}>⭐ Best</Text>
                    </View>
                  )}
                  <Text style={styles.difficultyIcon}>{meta.icon}</Text>
                  <Text style={[styles.difficultyBtnLabel, { color: meta.color }]}>
                    {meta.label}
                  </Text>
                  <Text style={[styles.difficultyTime, { color: meta.color }]}>
                    {meta.description}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>
      ))}

      {/* Coming soon */}
      <Text style={styles.sectionTitle}>Coming Soon</Text>
      <View style={styles.comingSoonGrid}>
        {COMING_SOON.map((item) => (
          <Card key={item.title} variant="default" style={styles.comingSoonCard} padding="md">
            <Text style={styles.comingSoonIcon}>{item.icon}</Text>
            <Text style={styles.comingSoonTitle}>{item.title}</Text>
            <Text style={styles.comingSoonDesc} numberOfLines={2}>
              {item.description}
            </Text>
            <View style={styles.comingSoonBadge}>
              <Text style={styles.comingSoonBadgeText}>Soon</Text>
            </View>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

function StatChip({ icon, label }: { icon: string; label: string }) {
  return (
    <View style={styles.statChip}>
      <Text style={{ fontSize: 12 }}>{icon}</Text>
      <Text style={styles.statChipText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.md },
  header: { marginBottom: Spacing.lg },
  title: {
    fontSize: FontSize.xxxl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    letterSpacing: -0.5,
  },
  subtitle: { fontSize: FontSize.md, color: Colors.textSecondary, marginTop: 4 },
  exerciseCard: { marginBottom: Spacing.lg },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseMeta: { flex: 1, gap: 6 },
  exerciseTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
  },
  categoryTag: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  categoryText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  exerciseDesc: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  statsRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.lg },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  statChipText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  recommendCard: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  recommendHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  recommendTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  adaptiveBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  adaptiveBadgeText: { fontSize: FontSize.xs, fontWeight: FontWeight.bold },
  encouragement: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  readinessRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  readinessLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: FontWeight.medium },
  readinessPct: { fontSize: FontSize.xs, color: Colors.primary, fontWeight: FontWeight.bold },
  recommendFootnote: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 8,
  },
  difficultyLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  difficultyRow: { flexDirection: 'row', gap: Spacing.sm },
  difficultyBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: Radius.md,
    gap: 4,
  },
  difficultyBtnRecommended: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  recommendedBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    marginBottom: 2,
  },
  recommendedBadgeText: { fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white },
  difficultyIcon: { fontSize: 18 },
  difficultyBtnLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  difficultyTime: { fontSize: 10, fontWeight: FontWeight.medium },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  comingSoonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  comingSoonCard: { width: '47.5%', gap: 6 },
  comingSoonIcon: { fontSize: 28 },
  comingSoonTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
  },
  comingSoonDesc: { fontSize: FontSize.xs, color: Colors.textSecondary, lineHeight: 16 },
  comingSoonBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  comingSoonBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.primary,
  },
});
