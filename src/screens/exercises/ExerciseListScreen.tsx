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
import { ExerciseType, RootStackParamList , CognitiveDomain } from '../../types';
import { Colors, DomainText, FontSize, FontWeight, Spacing, Radius } from '../../constants/theme';
import Card from '../../components/Card';
import ProgressBar from '../../components/ProgressBar';
import { assessUnlock, MasterySessionLike } from '../../utils/masteryEngine';
import { useProgressStore, SessionRecord, ExerciseLevelState, LevelBest } from '../../store/progressStore';
import { getAvailableEngines, ExerciseEngine } from '../../utils/engines';
import { getProgression } from '../../utils/engines/progressions';
import { LevelProgression, humanizeMechanic, levelToLegacyDifficulty, getLevel } from '../../utils/engines/levelSpec';
import { DOMAIN_META, DOMAIN_ORDER } from '../../constants/domains';
import { useFactMasteryStore } from '../../store/factMasteryStore';
import { allFacts, masteredCount, masterySummary } from '../../utils/factMastery';
import { useCalibrationStore } from '../../store/calibrationStore';
import { plateauNudge } from '../../utils/calibrationSummary';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function ExerciseListScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { sessionHistory, exerciseLevels, bestPerLevel, setExerciseLevel } = useProgressStore();

  const engines = getAvailableEngines();
  const coveredDomains = new Set(engines.map((e) => e.meta.domain));
  const lockedDomains = DOMAIN_ORDER.filter((d) => !coveredDomains.has(d));

  const handleStartLevel = (
    exerciseType: ExerciseType,
    level: number,
    progression: LevelProgression,
  ) => {
    setExerciseLevel(exerciseType, level);
    // Engines still receive a legacy Difficulty as a fallback generation knob,
    // the *display* never shows it, but the engines' default ranges (operand
    // bounds etc.) are still keyed off this enum until each engine consumes
    // the full DifficultyVector. Resolving it here keeps the migration
    // incremental.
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
        <Text style={styles.subtitle}>
          {engines.length} exercise{engines.length === 1 ? '' : 's'} · climb the level ladder
        </Text>
      </View>

      {engines.map((engine) => (
        <EngineCard
          key={engine.meta.type}
          engine={engine}
          sessionHistory={sessionHistory}
          progression={getProgression(engine.meta.type)}
          levelState={exerciseLevels[engine.meta.type]}
          bestByLevel={bestPerLevel[engine.meta.type] ?? {}}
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
  progression,
  levelState,
  bestByLevel,
  onStartLevel,
}: {
  engine: ExerciseEngine;
  sessionHistory: SessionRecord[];
  progression: LevelProgression | undefined;
  levelState: ExerciseLevelState | undefined;
  bestByLevel: Record<number, LevelBest>;
  onStartLevel: (
    exerciseType: ExerciseType,
    level: number,
    progression: LevelProgression,
  ) => void;
}) {
  const domain = engine.meta.domain as CognitiveDomain;
  const domainMeta = DOMAIN_META[domain];

  return (
    <Card variant="elevated" style={styles.exerciseCard} padding="lg">
      <View style={styles.exerciseHeader}>
        <View style={[styles.iconBadge, { backgroundColor: `${domainMeta.color}18` }]}>
          <Text style={{ fontSize: 28 }}>{engine.meta.icon}</Text>
        </View>
        <View style={styles.exerciseMeta}>
          <Text style={styles.exerciseTitle}>{engine.meta.title}</Text>
          <View style={[styles.categoryTag, { backgroundColor: `${domainMeta.color}18` }]}>
            <Text style={[styles.categoryText, { color: DomainText[domain] }]}>
              {domainMeta.label}
            </Text>
          </View>
        </View>
      </View>

      <Text style={styles.exerciseDesc}>{engine.meta.description}</Text>

      {progression && (
        <LevelLadder
          progression={progression}
          levelState={levelState}
          sessionHistory={sessionHistory}
          bestByLevel={bestByLevel}
          onStartLevel={onStartLevel}
        />
      )}

      {/* Times Tables is the one exercise with a fact-by-fact record, so it
          gets a link straight to its 12 x 12 mastery grid. */}
      {engine.meta.type === 'times-tables' && <TimesTablesGridLink />}
    </Card>
  );
}

function TimesTablesGridLink() {
  const navigation = useNavigation<Nav>();
  const stats = useFactMasteryStore((s) => s.stats);
  const facts = allFacts();
  const mastered = masterySummary(facts, stats).mastered;

  return (
    <TouchableOpacity
      style={styles.gridLink}
      onPress={() => navigation.navigate('TimesTables')}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`Open the times tables grid. ${mastered} of ${facts.length} facts mastered.`}
    >
      <View style={styles.gridLinkText}>
        <Text style={styles.gridLinkTitle}>Your 12 x 12 grid</Text>
        <Text style={styles.gridLinkSub}>
          {mastered} of {facts.length} facts known instantly
        </Text>
      </View>
      <Text style={styles.gridLinkChevron}>›</Text>
    </TouchableOpacity>
  );
}

function LevelLadder({
  progression,
  levelState,
  sessionHistory,
  bestByLevel,
  onStartLevel,
}: {
  progression: LevelProgression;
  levelState: ExerciseLevelState | undefined;
  sessionHistory: SessionRecord[];
  bestByLevel: Record<number, LevelBest>;
  onStartLevel: (
    exerciseType: ExerciseType,
    level: number,
    progression: LevelProgression,
  ) => void;
}) {
  const highestUnlocked = levelState?.highestUnlocked ?? 1;
  const currentLevel = levelState?.currentLevel ?? 1;
  const factsMastered = useFactMasteryStore((s) => masteredCount(s.stats));

  // The app already knew both halves of this, the staircase pegged at the top
  // of the level, and a higher level unlocked, and never put them together.
  const byLevel = useCalibrationStore((s) => s.byLevel);
  const plateau = plateauNudge({
    exerciseType: progression.exerciseType,
    levelState,
    byLevel,
  });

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

  // Times Tables gates its top levels on the grid itself, not just on sessions
  // played, see minItemsMastered in its progression.
  const assessment = assessUnlock(progression, currentLevel, masteryHistory, {
    itemsMastered: progression.exerciseType === 'times-tables' ? factsMastered : undefined,
  });
  const nextLevel = assessment.nextLevel;
  const blockers = assessment.blockers;
  const progressPct = Math.round(assessment.progressToNext * 100);

  return (
    <View style={styles.ladderWrap}>
      <Text style={styles.ladderTitle}>Levels</Text>

      {(() => {
        // Extend the visible ladder with a handful of procedural levels past
        // the hand-authored ceiling, Candy Crush-style. Show up to
        // `PROCEDURAL_PEEK` levels past the player's highest unlocked, so
        // they always see three tiers of "next" ahead of them without an
        // infinite scroll.
        const PROCEDURAL_PEEK = 3;
        const visibleMax = progression.extension
          ? Math.min(
              progression.levels.length + Math.max(3, highestUnlocked - progression.levels.length + PROCEDURAL_PEEK),
              progression.levels.length + 50, // hard safety cap
            )
          : progression.levels.length;
        const visibleLevels = [];
        for (let n = 1; n <= visibleMax; n++) {
          const spec = n <= progression.levels.length
            ? progression.levels[n - 1]
            : getLevel(progression, n);
          if (spec) visibleLevels.push(spec);
        }
        return visibleLevels;
      })().map((spec) => {
        const isUnlocked = spec.level <= highestUnlocked;
        const isCurrent = spec.level === currentLevel;
        const isProcedural = spec.level > progression.levels.length;
        // Rare-tier detection: procedural labels past cycle 1 carry a `✨N`
        // marker (see `proceduralLabel` in levelSpec.ts). Cycle ≥ 2 gets a
        // distinct purple accent + sparkle border so the endless ladder
        // feels rewarding rather than same-y past the first climb.
        const cycleMatch = spec.label.match(/✨(\d+)/);
        const rareCycle = cycleMatch ? parseInt(cycleMatch[1], 10) : 1;
        const isRare = isProcedural && rareCycle >= 2;
        return (
          <TouchableOpacity
            key={spec.level}
            style={[
              styles.levelRow,
              isCurrent && styles.levelRowCurrent,
              !isUnlocked && styles.levelRowLocked,
              isRare && styles.levelRowRare,
            ]}
            disabled={!isUnlocked}
            onPress={() => onStartLevel(progression.exerciseType, spec.level, progression)}
            accessibilityRole="button"
            accessibilityLabel={`Level ${spec.level}, ${spec.label}${isUnlocked ? '' : ', locked'}`}
            accessibilityState={{ disabled: !isUnlocked, selected: isCurrent }}
            activeOpacity={0.75}
          >
            <View style={[styles.levelNumberBadge, isRare && styles.levelNumberBadgeRare]}>
              <Text style={[styles.levelNumberText, isRare && styles.levelNumberTextRare]}>{spec.level}</Text>
            </View>
            <View style={styles.levelMeta}>
              <Text
                style={[
                  styles.levelLabel,
                  !isUnlocked && styles.levelLabelLocked,
                  isRare && styles.levelLabelRare,
                ]}
              >
                {isRare ? '✦ ' : ''}
                {spec.label}
                {spec.isBoss ? ' 👑' : ''}
                {isProcedural && !spec.isBoss && !isRare ? ' ∞' : ''}
              </Text>
              {(() => {
                // Stars + personal best. Only shown for levels the player has
                // actually cleared, never surfaces empty rows for unattempted
                // tiers. Locked levels never get stars either (impossible).
                const best = bestByLevel[spec.level];
                if (!best || best.stars === 0) return null;
                const starFill = '★'.repeat(best.stars);
                const starEmpty = '☆'.repeat(3 - best.stars);
                return (
                  <View style={styles.starsAndBestRow}>
                    <Text style={styles.starsText}>
                      <Text style={styles.starsFilled}>{starFill}</Text>
                      <Text style={styles.starsEmpty}>{starEmpty}</Text>
                    </Text>
                    <Text style={styles.bestScoreText}>
                      Best {best.bestScore.toLocaleString()}
                    </Text>
                  </View>
                );
              })()}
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

      {plateau && (
        <TouchableOpacity
          style={styles.plateauCard}
          onPress={() => onStartLevel(progression.exerciseType, plateau.suggestedLevel, progression)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`You've outgrown level ${plateau.currentLevel}. Move up to level ${plateau.suggestedLevel}, ${plateau.suggestedLabel}.`}
        >
          <Text style={styles.plateauIcon}>↗</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.plateauTitle}>
              You&apos;ve outgrown Lv {plateau.currentLevel}
            </Text>
            <Text style={styles.plateauSub}>
              Difficulty here is maxed out. Lv {plateau.suggestedLevel} · {plateau.suggestedLabel} is already open
            </Text>
          </View>
          <Text style={styles.plateauChevron}>›</Text>
        </TouchableOpacity>
      )}

      {/* Only while the next level is genuinely locked. `assessUnlock` measures
          from whichever level is current, so a player who dropped back below
          their ceiling was shown "Next: The Sixes · 1/3 sessions" for a level
          they had already unlocked, and, now, directly under a nudge telling
          them to jump two levels past it. */}
      {nextLevel && nextLevel.level > highestUnlocked && (
        <View style={styles.unlockProgress}>
          <View style={styles.unlockHeader}>
            <Text style={styles.unlockTitle}>Next: {nextLevel.label}</Text>
            <Text style={styles.unlockPct}>{progressPct}%</Text>
          </View>
          <ProgressBar
            progress={assessment.progressToNext}
            color={Colors.primaryText}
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
  plateauCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.successLight,
    borderRadius: Radius.md,
  },
  plateauIcon: { fontSize: 20, color: Colors.successText, fontWeight: FontWeight.bold },
  plateauTitle: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.successText },
  plateauSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 1 },
  plateauChevron: { fontSize: 22, color: Colors.successText },

  gridLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.md,
  },
  gridLinkText: { gap: 2 },
  gridLinkTitle: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.primaryDark },
  gridLinkSub: { fontSize: FontSize.sm, color: Colors.textSecondary },
  gridLinkChevron: { fontSize: 24, color: Colors.primaryDark },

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
  comingSoonBadgeText: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold, color: Colors.primaryText },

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
  // Rare-tier styling: procedural levels past the first climb (cycle 2+).
  // Purple accent picks up the "reasoning" domain hue by design, feels
  // premium without stepping on any anchor's brand.
  levelRowRare: {
    backgroundColor: Colors.violetLight,
    borderColor: Colors.violetBorder,
    borderWidth: 1.5,
  },
  levelNumberBadgeRare: {
    backgroundColor: Colors.violet,
  },
  levelNumberTextRare: {
    color: Colors.white,
  },
  levelLabelRare: {
    color: Colors.violetText,
    fontStyle: 'italic',
  },
  levelLabelLocked: { color: Colors.textMuted },
  starsAndBestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 3,
  },
  starsText: { fontSize: 14, letterSpacing: 1 },
  starsFilled: { color: Colors.star },
  starsEmpty: { color: Colors.border },
  bestScoreText: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    fontWeight: FontWeight.semibold,
  },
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
    backgroundColor: Colors.warningLight,
    borderColor: Colors.warning,
  },
  mechanicChipText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    textTransform: 'lowercase',
    letterSpacing: 0.2,
  },
  mechanicChipTextBoss: { color: Colors.warningText },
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
  unlockPct: { fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: Colors.primaryText },
  unlockBlockers: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4 },
});
