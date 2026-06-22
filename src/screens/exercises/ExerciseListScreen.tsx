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
import { Difficulty, ExerciseType, RootStackParamList } from '../../types';
import { Colors, FontSize, FontWeight, Spacing, Radius } from '../../constants/theme';
import Card from '../../components/Card';
import ProgressBar from '../../components/ProgressBar';
import { assessDifficulty } from '../../utils/difficultyEngine';
import { assessUnlock, MasterySessionLike } from '../../utils/masteryEngine';
import { useProgressStore, SessionRecord, DomainStat, ExerciseLevelState } from '../../store/progressStore';
import { getAvailableEngines, ExerciseEngine } from '../../utils/engines';
import { getProgression } from '../../utils/engines/progressions';
import { LevelProgression, humanizeMechanic, levelToLegacyDifficulty } from '../../utils/engines/levelSpec';
import { DOMAIN_META, DOMAIN_ORDER } from '../../constants/domains';
import { CognitiveDomain } from '../../types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const DIFFICULTY_META: Record<Difficulty, { label: string; color: string; bg: string; icon: string }> = {
  beginner: { label: 'Beginner', color: Colors.accent,  bg: Colors.accentLight,  icon: '🌱' },
  easy:     { label: 'Easy',     color: Colors.success, bg: Colors.successLight, icon: '🟢' },
  medium:   { label: 'Medium',   color: Colors.warning, bg: Colors.warningLight, icon: '🟡' },
  hard:     { label: 'Hard',     color: Colors.error,   bg: Colors.errorLight,   icon: '🔴' },
};

export default function ExerciseListScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { sessionHistory, domains, exerciseLevels, setExerciseLevel } = useProgressStore();

  const engines = getAvailableEngines();
  const coveredDomains = new Set(engines.map((e) => e.meta.domain));
  const lockedDomains = DOMAIN_ORDER.filter((d) => !coveredDomains.has(d));

  const handleStart = (difficulty: Difficulty, exerciseType: ExerciseType) => {
    navigation.navigate('ExerciseGame', { difficulty, exerciseType });
  };

  const handleStartLevel = (
    exerciseType: ExerciseType,
    level: number,
    progression: LevelProgression,
  ) => {
    setExerciseLevel(exerciseType, level);
    // Map the level back to a legacy Difficulty so engines that haven't
    // migrated to read DifficultyVector directly keep generating correctly.
    const difficulty = levelToLegacyDifficulty(progression, level);
    navigation.navigate('ExerciseGame', { exerciseType, difficulty, level });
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
      <View style={styles.header}>
        <Text style={styles.title}>Train</Text>
        <Text style={styles.subtitle}>{engines.length} exercises · 4 difficulty levels</Text>
      </View>

      {engines.map((engine) => (
        <EngineCard
          key={engine.meta.type}
          engine={engine}
          sessionHistory={sessionHistory}
          domainStat={domains[engine.meta.domain]}
          progression={getProgression(engine.meta.type)}
          levelState={exerciseLevels[engine.meta.type]}
          onStart={handleStart}
          onStartLevel={handleStartLevel}
        />
      ))}

      {lockedDomains.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Coming Soon</Text>
          <View style={styles.comingSoonGrid}>
            {lockedDomains.map((d) => {
              const meta = DOMAIN_META[d];
              return (
                <Card key={d} variant="default" style={styles.comingSoonCard} padding="md">
                  <Text style={styles.comingSoonIcon}>{meta.icon}</Text>
                  <Text style={styles.comingSoonTitle}>{meta.label}</Text>
                  <Text style={styles.comingSoonDesc} numberOfLines={2}>{meta.blurb}</Text>
                  <View style={styles.comingSoonBadge}>
                    <Text style={styles.comingSoonBadgeText}>Soon</Text>
                  </View>
                </Card>
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function EngineCard({
  engine,
  sessionHistory,
  domainStat,
  progression,
  levelState,
  onStart,
  onStartLevel,
}: {
  engine: ExerciseEngine;
  sessionHistory: SessionRecord[];
  domainStat: DomainStat;
  progression: LevelProgression | undefined;
  levelState: ExerciseLevelState | undefined;
  onStart: (difficulty: Difficulty, exerciseType: ExerciseType) => void;
  onStartLevel: (
    exerciseType: ExerciseType,
    level: number,
    progression: LevelProgression,
  ) => void;
}) {
  const domain = engine.meta.domain as CognitiveDomain;
  const domainMeta = DOMAIN_META[domain];
  const domainHistory = sessionHistory.filter((r) => r.domain === domain);
  const assessment = assessDifficulty(domainHistory, domainStat.adaptiveDifficulty);
  const hasData = assessment.metrics.sessionCount >= 2;
  const usesProgression = progression != null;

  return (
    <Card variant="elevated" style={styles.exerciseCard} padding="lg">
      <View style={styles.exerciseHeader}>
        <View style={[styles.iconBadge, { backgroundColor: `${domainMeta.color}18` }]}>
          <Text style={{ fontSize: 28 }}>{engine.meta.icon}</Text>
        </View>
        <View style={styles.exerciseMeta}>
          <Text style={styles.exerciseTitle}>{engine.meta.title}</Text>
          <View style={[styles.categoryTag, { backgroundColor: `${domainMeta.color}18` }]}>
            <Text style={[styles.categoryText, { color: domainMeta.color }]}>
              {domainMeta.label}
            </Text>
          </View>
        </View>
      </View>

      <Text style={styles.exerciseDesc}>{engine.meta.description}</Text>

      {usesProgression && progression && (
        <LevelLadder
          progression={progression}
          levelState={levelState}
          sessionHistory={sessionHistory}
          onStartLevel={onStartLevel}
        />
      )}

      {/* Adaptive recommendation — only when no level progression is registered. */}
      {!usesProgression && hasData && (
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

      {!usesProgression && (
        <>
          <Text style={styles.difficultyLabel}>Choose difficulty</Text>
          <View style={styles.difficultyRow}>
            {(['beginner', 'easy', 'medium', 'hard'] as Difficulty[]).map((d) => {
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
                  onPress={() => onStart(d, engine.meta.type)}
                  activeOpacity={0.75}
                >
                  {isRecommended && (
                    <View style={styles.recommendedBadge}>
                      <Text style={styles.recommendedBadgeText}>⭐ Best</Text>
                    </View>
                  )}
                  <Text style={styles.difficultyIcon}>{meta.icon}</Text>
                  <Text style={[styles.difficultyBtnLabel, { color: meta.color }]}>{meta.label}</Text>
                  <Text style={[styles.difficultyTime, { color: meta.color }]}>
                    ⚡ ~{Math.round(engine.parTimeMs(d) / 1000)}s
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}
    </Card>
  );
}

function LevelLadder({
  progression,
  levelState,
  sessionHistory,
  onStartLevel,
}: {
  progression: LevelProgression;
  levelState: ExerciseLevelState | undefined;
  sessionHistory: SessionRecord[];
  onStartLevel: (
    exerciseType: ExerciseType,
    level: number,
    progression: LevelProgression,
  ) => void;
}) {
  const highestUnlocked = levelState?.highestUnlocked ?? 1;
  const currentLevel = levelState?.currentLevel ?? 1;

  // Build the mastery session view assessUnlock expects, scoped to this
  // exercise so other exercises don't contribute to the unlock signal.
  const masteryHistory: MasterySessionLike[] = sessionHistory
    .filter((r) => r.exerciseType === progression.exerciseType)
    .map((r) => ({
      level: r.level ?? currentLevel,
      accuracy: r.accuracy,
      avgResponseTimeMs: r.avgResponseTimeMs,
      hintsUsed: r.hintsUsed,
      isBossRound: r.isBossRound,
    }));

  const assessment = assessUnlock(progression, currentLevel, masteryHistory);
  const nextLevel = assessment.nextLevel;
  const blockers = assessment.blockers;
  const progressPct = Math.round(assessment.progressToNext * 100);

  return (
    <View style={styles.ladderWrap}>
      <Text style={styles.ladderTitle}>Levels</Text>

      {progression.levels.map((spec) => {
        const isUnlocked = spec.level <= highestUnlocked;
        const isCurrent = spec.level === currentLevel;
        return (
          <TouchableOpacity
            key={spec.level}
            style={[
              styles.levelRow,
              isCurrent && styles.levelRowCurrent,
              !isUnlocked && styles.levelRowLocked,
            ]}
            disabled={!isUnlocked}
            onPress={() => onStartLevel(progression.exerciseType, spec.level, progression)}
            activeOpacity={0.75}
          >
            <View style={styles.levelNumberBadge}>
              <Text style={styles.levelNumberText}>{spec.level}</Text>
            </View>
            <View style={styles.levelMeta}>
              <Text style={[styles.levelLabel, !isUnlocked && styles.levelLabelLocked]}>
                {spec.label}
                {spec.isBoss ? ' 👑' : ''}
              </Text>
              {spec.mechanics.length > 0 && (
                <View style={styles.mechanicChipRow}>
                  {spec.mechanics.map((m) => (
                    <View
                      key={m}
                      style={[
                        styles.mechanicChip,
                        m === 'boss' && styles.mechanicChipBoss,
                      ]}
                    >
                      <Text
                        style={[
                          styles.mechanicChipText,
                          m === 'boss' && styles.mechanicChipTextBoss,
                        ]}
                      >
                        {humanizeMechanic(m)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
            {isCurrent && (
              <View style={styles.currentBadge}>
                <Text style={styles.currentBadgeText}>Current</Text>
              </View>
            )}
            {!isUnlocked && <Text style={styles.lockIcon}>🔒</Text>}
          </TouchableOpacity>
        );
      })}

      {nextLevel && (
        <View style={styles.unlockProgress}>
          <View style={styles.unlockHeader}>
            <Text style={styles.unlockTitle}>Next: {nextLevel.label}</Text>
            <Text style={styles.unlockPct}>{progressPct}%</Text>
          </View>
          <ProgressBar
            progress={assessment.progressToNext}
            color={Colors.primary}
            trackColor={Colors.primaryLight}
            height={6}
          />
          {blockers.length > 0 && (
            <Text style={styles.unlockBlockers}>
              {blockers.map((b) => formatBlocker(b)).join(' · ')}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

function formatBlocker(b: { kind: string; have: number; need: number }): string {
  switch (b.kind) {
    case 'minSessions':         return `${b.have}/${b.need} sessions`;
    case 'minAccuracy':         return `${Math.round(b.have * 100)}/${Math.round(b.need * 100)}% accuracy`;
    case 'minStreak':           return `streak ${b.have}/${b.need}`;
    case 'noHintCompletions':   return `no-hint ${b.have}/${b.need}`;
    case 'bossWinsRequired':    return `boss wins ${b.have}/${b.need}`;
    case 'minSpeedRatio':       return `speed ${Math.round(b.have * 100)}/${Math.round(b.need * 100)}%`;
    default:                    return `${b.kind} ${b.have}/${b.need}`;
  }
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
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  categoryText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  exerciseDesc: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginBottom: Spacing.md,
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
  adaptiveBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.full },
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
  recommendFootnote: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 8 },
  difficultyLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  difficultyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  difficultyBtn: {
    width: '48%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: Radius.md,
    gap: 4,
  },
  difficultyBtnRecommended: { borderWidth: 2, borderColor: Colors.primary },
  recommendedBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    marginBottom: 2,
  },
  recommendedBadgeText: { fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white },
  difficultyIcon: { fontSize: 18 },
  difficultyBtnLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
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
  comingSoonTitle: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  comingSoonDesc: { fontSize: FontSize.xs, color: Colors.textSecondary, lineHeight: 16 },
  comingSoonBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  comingSoonBadgeText: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold, color: Colors.primary },

  // Level ladder
  ladderWrap: { marginBottom: Spacing.md, gap: Spacing.sm },
  ladderTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  levelRowCurrent: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  levelRowLocked: { opacity: 0.5 },
  levelNumberBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelNumberText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.text },
  levelMeta: { flex: 1, gap: 2 },
  levelLabel: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  levelLabelLocked: { color: Colors.textMuted },
  mechanicChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  mechanicChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  mechanicChipBoss: {
    backgroundColor: '#FFF4E0',
    borderColor: Colors.warning,
  },
  mechanicChipText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    textTransform: 'lowercase',
    letterSpacing: 0.2,
  },
  mechanicChipTextBoss: { color: Colors.warning },
  currentBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  currentBadgeText: { fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white },
  lockIcon: { fontSize: 18 },
  unlockProgress: {
    marginTop: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 6,
  },
  unlockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  unlockTitle: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.text },
  unlockPct: { fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: Colors.primary },
  unlockBlockers: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4 },
});
