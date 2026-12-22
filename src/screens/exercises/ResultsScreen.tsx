import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Animated,
  Share,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { timing, spring } from '../../utils/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../types';
import { Colors, RARITY_COLORS, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../constants/theme';
import { gradeSession } from '../../utils/scoringEngine';
import { getEngine } from '../../utils/engines';
import { ownShareOf, splitByExercise } from '../../utils/sessionCredit';
import { assignedLaunch } from './launchParams';
import { useWorkoutStore } from '../../store/workoutStore';
import {
  useProgressStore,
  getLevelProgress,
  ACHIEVEMENTS,
  AchievementId,
  PendingExerciseUnlock,
} from '../../store/progressStore';
import { getProgression } from '../../utils/engines/progressions';
import { getLevel } from '../../utils/engines/levelSpec';
import { hapticSuccess, hapticHeavy } from '../../utils/haptics';
import { playSound, preloadSounds } from '../../utils/sound';
import Card from '../../components/Card';
import ProgressBar from '../../components/ProgressBar';
import { describeChallenge } from '../../utils/adaptiveDifficulty';
import { describeExposure, ufovThresholdMs } from '../../utils/engines/ufov';
import { useCalibrationStore } from '../../store/calibrationStore';
import PrimaryButton from '../../components/PrimaryButton';

type Props = NativeStackScreenProps<RootStackParamList, 'Results'>;

const { width: SCREEN_W } = Dimensions.get('window');
const CONFETTI_COLORS = ['#FFD700', '#7C3AED', '#0A84FF', '#FF6B6B', '#34C759', '#FF9500'];
const CONFETTI_COUNT = 24;

/**
 * Confetti burst. `count` scales with milestone rarity so the visual matches
 * the emotional stakes, a first clear should feel bigger than a routine
 * level-up. Value is baked at first render via `useRef`, so pass a stable
 * count for the mount lifetime.
 */
function ConfettiBurst({ active, count = CONFETTI_COUNT }: { active: boolean; count?: number }) {
  const particles = useRef(
    Array.from({ length: count }, () => ({
      x: new Animated.Value(SCREEN_W / 2),
      y: new Animated.Value(-20),
      rotate: new Animated.Value(0),
      opacity: new Animated.Value(1),
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      size: 6 + Math.random() * 6,
    }))
  ).current;

  useEffect(() => {
    if (!active) return;
    const anims = particles.map((p) => {
      const targetX = Math.random() * SCREEN_W;
      const targetY = 200 + Math.random() * 400;
      const dur = 800 + Math.random() * 600;
      return Animated.parallel([
        timing(p.x, { toValue: targetX, duration: dur, useNativeDriver: true }),
        timing(p.y, { toValue: targetY, duration: dur, useNativeDriver: true }),
        timing(p.rotate, { toValue: 4 + Math.random() * 4, duration: dur, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(dur * 0.6),
          timing(p.opacity, { toValue: 0, duration: dur * 0.4, useNativeDriver: true }),
        ]),
      ]);
    });
    Animated.stagger(30, anims).start();
  }, [active]);

  if (!active) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {particles.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            width: p.size,
            height: p.size * 1.4,
            borderRadius: 2,
            backgroundColor: p.color,
            opacity: p.opacity,
            transform: [
              { translateX: p.x },
              { translateY: p.y },
              { rotate: p.rotate.interpolate({ inputRange: [0, 8], outputRange: ['0deg', '720deg'] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

const GRADE_META: Record<string, { color: string; bg: string; label: string }> = {
  S: { color: Colors.violetText, bg: Colors.violetLight, label: 'Perfect!' },
  A: { color: Colors.successText,  bg: Colors.successLight, label: 'Excellent!' },
  B: { color: Colors.primaryText,  bg: Colors.primaryLight, label: 'Great work!' },
  C: { color: Colors.warningText,  bg: Colors.warningLight, label: 'Keep going!' },
  D: { color: Colors.errorText,    bg: Colors.errorLight,   label: 'Keep practising' },
};

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem}s` : `${rem}s`;
}

const CHALLENGE_BG: Record<string, string> = {
  'settling-in': Colors.primaryLight,
  mastered: Colors.successLight,
  'too-easy': Colors.warningLight,
  'sweet-spot': Colors.successLight,
  'too-hard': Colors.errorLight,
};

const CHALLENGE_FG: Record<string, string> = {
  'settling-in': Colors.primaryDark,
  mastered: Colors.successText,
  'too-easy': Colors.warningText,
  'sweet-spot': Colors.successText,
  'too-hard': Colors.errorText,
};

export default function ResultsScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { sessionResult, workoutDate, review } = route.params;
  const isReview = review === true;
  const {
    totalScore,
    accuracy,
    avgResponseTimeMs,
    totalDurationMs,
    xpEarned,
    difficulty,
    questions,
    exerciseType,
    level,
    isBossRound,
  } = sessionResult;
  // The session's level label (e.g. "Apprentice") is the user-facing tier.
  // The legacy `difficulty` enum stays available for the internal scoring/grade
  // helpers but is never shown in the UI.
  const progression = getProgression(exerciseType);
  const levelSpec = progression && level != null ? getLevel(progression, level) : undefined;
  const getCalibration = useCalibrationStore((s) => s.get);
  // A Marathon is filed under one exercise but played across all five domains,
  // so it goes by its own name.
  const isMarathon = useMemo(() => splitByExercise(questions) != null, [questions]);
  const title = isMarathon ? 'Daily Marathon' : getEngine(exerciseType).meta.title;
  const badge = isBossRound
    ? `👑 Boss Round · ${title}`
    : levelSpec
      ? `Lv ${level} · ${levelSpec.label} · ${title}`
      : title;

  // Read gamification outcomes that were set when the session was recorded
  const {
    pendingLevelUps,
    pendingAchievements,
    pendingExerciseUnlocks,
    pendingBestDelta,
    level: currentLevel,
    xp,
    clearPending,
  } = useProgressStore();
  const [levelUps] = useState(pendingLevelUps);
  const [newAchievements] = useState<AchievementId[]>([...pendingAchievements]);
  const [exerciseUnlocks] = useState<PendingExerciseUnlock[]>([...pendingExerciseUnlocks]);
  const [bestDelta] = useState(pendingBestDelta);
  const levelProgress = getLevelProgress(xp);

  // Next incomplete exercise in today's workout (for "Next Exercise").
  const workout = useWorkoutStore((s) => (workoutDate ? s.workouts[workoutDate] : undefined));
  const nextExercise = workout?.exercises.find((e) => !e.completed);

  // Confetti fires on any milestone worth celebrating: a real XP level-up,
  // an exercise-level unlock, a *new* personal best, or the moment the player
  // crosses into a higher star tier on this level.
  const hasCelebration = levelUps > 0
    || exerciseUnlocks.length > 0
    || !!bestDelta?.isNewBest
    || !!bestDelta?.isNewStarTier
    || !!bestDelta?.isFirstClear;

  // Scale the burst with the rarity of the milestone. A 3-star tier crossing
  // or boss round pass is the biggest moment, pump the particle count so
  // the visual pop matches. A plain "you cleared it" gets a normal burst.
  const confettiCount = (() => {
    if (!hasCelebration) return 0;
    const bigMilestone = bestDelta?.isNewStarTier
      || (bestDelta?.newStars === 3)
      || sessionResult.isBossRound;
    const mediumMilestone = bestDelta?.isNewBest || bestDelta?.isFirstClear;
    if (bigMilestone) return 60;
    if (mediumMilestone) return 40;
    return 24;
  })();

  useEffect(() => {
    clearPending();
    preloadSounds();
    if (hasCelebration) {
      hapticHeavy();
      setTimeout(() => hapticSuccess(), 300);
      setTimeout(() => playSound('levelup'), 100);
      if (confettiCount >= 40) {
        setTimeout(() => playSound('confetti'), 600);
      }
    }
  }, []);

  const grade = gradeSession(accuracy, totalScore, difficulty);
  // Framing depends on how long they've been at this level: a clean sweep on
  // a brand-new level is a good start, not a mis-pitch. See describeChallenge.
  // Only meaningful for the briefly-flashed task; null everywhere else.
  const ufovThreshold = useMemo(
    () => ufovThresholdMs(
      questions.map((q) => ({
        isCorrect: q.isCorrect,
        exposureMs: q.question.payload?.exposureMs as number | undefined,
      })),
    ),
    [questions],
  );

  // It talks about "this level", so a session without one has nothing to read,
  // and a Mix goes by the questions that were asked at it.
  const challenge = progression && level != null
    ? describeChallenge(ownShareOf(sessionResult)?.accuracy ?? accuracy, {
      sessionsAtLevel: getCalibration(exerciseType, level).sessions,
      atTopOfLadder: getLevel(progression, level + 1) == null,
    })
    : null;
  const gradeMeta = GRADE_META[grade];
  const correctCount = questions.filter((q) => q.isCorrect).length;
  const wrongQuestions = questions.filter((q) => !q.isCorrect);

  // ─── Entry animations ───────────────────────────────────────────────────────
  const headerScale = useRef(new Animated.Value(0.7)).current;
  const headerOpacity = useRef(new Animated.Value(0)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const contentSlide = useRef(new Animated.Value(24)).current;
  const bonusOpacity = useRef(new Animated.Value(0)).current;
  const bonusSlide = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        spring(headerScale, { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
        timing(headerOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      ]),
      Animated.parallel([
        timing(contentOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        spring(contentSlide, { toValue: 0, tension: 70, friction: 12, useNativeDriver: true }),
      ]),
      Animated.parallel([
        timing(bonusOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
        spring(bonusSlide, { toValue: 0, tension: 80, friction: 10, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  const handleNextExercise = () => {
    if (!workout || !nextExercise) {
      navigation.navigate('Main');
      return;
    }
    navigation.replace('ExerciseGame', assignedLaunch(nextExercise, workout.date));
  };

  const handleBack = () => {
    if (isReview) navigation.goBack();
    else navigation.navigate('Main');
  };

  const handleShare = () => {
    Share.share({
      message:
        `🧠 Brain Cortex: ${title}\n` +
        `Grade ${grade} · ${Math.round(accuracy * 100)}% accuracy · ${totalScore.toLocaleString()} pts`,
    }).catch(() => {});
  };

  return (
    <View style={styles.flex}>
      <TouchableOpacity
        style={[styles.topBack, { top: insets.top + Spacing.sm }]}
        onPress={handleBack}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Text style={styles.topBackText}>‹ Back</Text>
      </TouchableOpacity>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
      {/* Grade hero */}
      <Animated.View
        style={[
          styles.heroSection,
          { transform: [{ scale: headerScale }], opacity: headerOpacity },
        ]}
      >
        <View style={[styles.gradeBadge, { backgroundColor: gradeMeta.bg }]}>
          <Text style={[styles.gradeText, { color: gradeMeta.color }]}>{grade}</Text>
        </View>
        <Text style={styles.gradeLabel}>{gradeMeta.label}</Text>
        <View style={styles.scoreRow}>
          <Text style={styles.scoreValue}>{totalScore.toLocaleString()}</Text>
          <Text style={styles.scoreUnit}>pts</Text>
        </View>
        <View style={styles.xpBadge}>
          <Text style={styles.xpText}>⚡ +{xpEarned} XP earned</Text>
        </View>
        <View style={[styles.difficultyBadge, { backgroundColor: isBossRound ? Colors.warningLight : Colors.primaryLight }]}>
          <Text style={[styles.difficultyText, { color: isBossRound ? Colors.warningText : Colors.primaryText }]}>
            {badge}
          </Text>
        </View>
      </Animated.View>

      {/* Personal-best delta banner, the biggest emotional payoff of a
          session. Fires on new best, first clear, or new star tier. On a
          non-best session we still surface a "you're X short of your best"
          line so the player has something concrete to chase. */}
      {bestDelta && (() => {
        // On first-ever clear of this level, celebrate that specifically.
        if (bestDelta.isFirstClear) {
          return (
            <View style={[styles.bestBanner, styles.bestBannerNew]}>
              <Text style={styles.bestBannerEmoji}>🚀</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.bestBannerTitle}>First clear!</Text>
                <Text style={styles.bestBannerBody}>
                  You just set the baseline: {bestDelta.newBestScore.toLocaleString()} pts.
                </Text>
              </View>
            </View>
          );
        }
        // New personal best beating a prior score.
        if (bestDelta.isNewBest) {
          const delta = bestDelta.newBestScore - bestDelta.previousBestScore;
          return (
            <View style={[styles.bestBanner, styles.bestBannerNew]}>
              <Text style={styles.bestBannerEmoji}>🎉</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.bestBannerTitle}>New personal best!</Text>
                <Text style={styles.bestBannerBody}>
                  +{delta.toLocaleString()} over your previous {bestDelta.previousBestScore.toLocaleString()}
                  {bestDelta.isNewStarTier ? ` · ${'★'.repeat(bestDelta.newStars)} unlocked` : ''}
                </Text>
              </View>
            </View>
          );
        }
        // Didn't beat the best, show the gap to chase next time.
        const gap = bestDelta.previousBestScore - bestDelta.sessionScore;
        return (
          <View style={[styles.bestBanner, styles.bestBannerNormal]}>
            <Text style={styles.bestBannerEmoji}>🎯</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.bestBannerTitleMuted}>Best {bestDelta.previousBestScore.toLocaleString()}</Text>
              <Text style={styles.bestBannerBody}>
                {gap > 0 ? `You were ${gap.toLocaleString()} short. One more run?` : 'You matched your best. Beat it next time?'}
              </Text>
            </View>
          </View>
        );
      })()}

      {/* Stats */}
      <Animated.View
        style={{ opacity: contentOpacity, transform: [{ translateY: contentSlide }] }}
      >
        {/* Accuracy card */}
        <Card variant="elevated" style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Accuracy</Text>
            <Text style={styles.accuracyFraction}>
              {correctCount} / {questions.length} correct
            </Text>
          </View>
          <View style={{ marginTop: Spacing.sm }}>
            <ProgressBar
              progress={accuracy}
              color={accuracy >= 0.8 ? Colors.success : accuracy >= 0.6 ? Colors.warning : Colors.error}
              height={12}
              showPercent
              animated
            />
          </View>

          {/* Where this session sat relative to the learning sweet spot.
              Deliberately context-aware: a clean sweep is a good start on a
              new level and the goal at the top of a ladder, it only reads as
              "outgrown" in between. See utils/adaptiveDifficulty. */}
          {challenge && (
            <View style={[styles.challengeRow, { backgroundColor: CHALLENGE_BG[challenge.band] }]}>
              <Text style={[styles.challengeLabel, { color: CHALLENGE_FG[challenge.band] }]}>
                {challenge.label}
              </Text>
              <Text style={styles.challengeDetail}>{challenge.detail}</Text>
            </View>
          )}
        </Card>

        {/* Wide Vision reports a threshold, not a score. Accuracy alone can't
            say it, 80% at 500ms and 80% at 160ms are different performances. */}
        {ufovThreshold != null && (
          <Card variant="elevated" style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Your glance</Text>
              <Text style={styles.accuracyFraction}>{describeExposure(ufovThreshold)}</Text>
            </View>
            <Text style={styles.thresholdValue}>
              {ufovThreshold}
              <Text style={styles.thresholdUnit}>ms</Text>
            </Text>
            <Text style={styles.thresholdCaption}>
              The briefest flash you read correctly. Lower is sharper, and this is the
              number that actually improves with practice.
            </Text>
          </Card>
        )}

        {/* Key stats grid */}
        <View style={styles.statsGrid}>
          <StatCard icon="⏱" label="Avg response" value={formatMs(avgResponseTimeMs)} />
          <StatCard icon="⏳" label="Total time" value={formatDuration(totalDurationMs)} />
          <StatCard icon="🔥" label="Best streak" value={`${bestStreak(questions)}x`} />
          <StatCard
            icon={isBossRound ? '👑' : '🎯'}
            label={levelSpec ? 'Level' : 'Mode'}
            value={levelSpec ? `${level} · ${levelSpec.label}` : isMarathon ? 'Marathon' : 'Practice'}
          />
        </View>

        {/* Question breakdown */}
        <Text style={styles.breakdownTitle}>Question Breakdown</Text>
        <Card variant="default" padding="none" style={styles.breakdownCard}>
          {questions.map((result, i) => {
            const label = result.question.displayText || result.question.prompt;
            return (
              <View
                key={result.question.id}
                style={[styles.breakdownRow, i > 0 && styles.breakdownBorder]}
              >
                <View style={[styles.resultDot, result.isCorrect ? styles.dotGreen : styles.dotRed]} />
                <View style={styles.breakdownMain}>
                  <Text style={styles.breakdownQ} numberOfLines={1}>{label}</Text>
                  <View style={styles.breakdownAnswers}>
                    <Text style={styles.breakdownAnswer} numberOfLines={1}>✓ {result.correctAnswerLabel}</Text>
                    {!result.isCorrect && (
                      <Text style={styles.breakdownWrong} numberOfLines={1}>
                        {result.userAnswerLabel === null ? 'No answer' : `You: ${result.userAnswerLabel}`}
                      </Text>
                    )}
                  </View>
                </View>
                <View style={styles.breakdownRight}>
                  <Text style={styles.breakdownPts}>{result.isCorrect ? `+${result.pointsEarned}` : '0'}</Text>
                  <Text style={styles.breakdownTime}>{formatMs(result.responseTimeMs)}</Text>
                </View>
              </View>
            );
          })}
        </Card>
      </Animated.View>

      {/* Level up + achievements (animated in after stats) */}
      <Animated.View style={{ opacity: bonusOpacity, transform: [{ translateY: bonusSlide }] }}>
        {/* Level up banner */}
        {levelUps > 0 && (
          <View style={styles.levelUpBanner}>
            <Text style={styles.levelUpEmoji}>🎉</Text>
            <View style={styles.levelUpText}>
              <Text style={styles.levelUpTitle}>Level Up!</Text>
              <Text style={styles.levelUpSub}>You are now Level {currentLevel}</Text>
            </View>
            <View style={styles.levelBadge}>
              <Text style={styles.levelBadgeText}>Lv.{currentLevel}</Text>
            </View>
          </View>
        )}

        {/* Per-exercise level unlock(s), fires when assessUnlock bumped
            highestUnlocked for this exercise type in recordExercise. */}
        {exerciseUnlocks.map((unlock) => {
          const progression = getProgression(unlock.type);
          const next = progression ? getLevel(progression, unlock.toLevel) : undefined;
          return (
            <View key={`${unlock.type}-${unlock.toLevel}`} style={styles.unlockBanner}>
              <Text style={styles.unlockEmoji}>{next?.isBoss ? '👑' : '🔓'}</Text>
              <View style={styles.unlockText}>
                <Text style={styles.unlockTitle}>
                  {next?.isBoss ? 'Boss Level Unlocked!' : 'New Level Unlocked!'}
                </Text>
                <Text style={styles.unlockSub}>
                  {next ? `Level ${unlock.toLevel} · ${next.label}` : `Level ${unlock.toLevel}`}
                </Text>
              </View>
              <View style={styles.unlockBadge}>
                <Text style={styles.unlockBadgeText}>Lv.{unlock.toLevel}</Text>
              </View>
            </View>
          );
        })}

        {/* New achievements */}
        {newAchievements.length > 0 && (
          <View style={styles.achievementsSection}>
            <Text style={styles.achievementsTitle}>🏆 Achievement{newAchievements.length > 1 ? 's' : ''} Unlocked</Text>
            {newAchievements.map((id) => {
              const meta = ACHIEVEMENTS[id];
              const rarityStyle = RARITY_COLORS[meta.rarity];
              return (
                <View key={id} style={[styles.achievementRow, { backgroundColor: rarityStyle.bg, borderColor: rarityStyle.border }]}>
                  <Text style={styles.achievementIcon}>{meta.icon}</Text>
                  <View style={styles.achievementInfo}>
                    <Text style={[styles.achievementTitle, { color: rarityStyle.text }]}>{meta.title}</Text>
                    <Text style={styles.achievementDesc}>{meta.description}</Text>
                  </View>
                  <View style={[styles.rarityBadge, { backgroundColor: rarityStyle.border }]}>
                    <Text style={[styles.rarityText, { color: rarityStyle.text }]}>
                      {meta.rarity.toUpperCase()}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Mistakes to review */}
        {wrongQuestions.length > 0 && (
          <View style={styles.mistakesSection}>
            <Text style={styles.mistakesTitle}>📖 Review Your Mistakes</Text>
            {wrongQuestions.map((r, i) => {
              const label = r.question.prompt ?? r.question.displayText;
              const rule = (r.question.payload as Record<string, unknown> | undefined)?.rule as string | undefined;
              return (
                <View key={`mistake-${i}`} style={styles.mistakeCard}>
                  <Text style={styles.mistakePrompt}>{label}</Text>
                  {r.question.displayText !== label && (
                    <Text style={styles.mistakeContext}>{r.question.displayText}</Text>
                  )}
                  <View style={styles.mistakeRow}>
                    <Text style={styles.mistakeWrong}>✗ {r.userAnswerLabel ?? 'No answer'}</Text>
                    <Text style={styles.mistakeCorrect}>✓ {r.correctAnswerLabel}</Text>
                  </View>
                  {rule && <Text style={styles.mistakeRule}>💡 {rule}</Text>}
                </View>
              );
            })}
          </View>
        )}

        {/* XP level progress */}
        <Card variant="elevated" style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Level {currentLevel}</Text>
              <Text style={styles.xpProgressSub}>
                {levelProgress.xpInLevel.toLocaleString()} / {levelProgress.xpNeeded.toLocaleString()} XP to Level {currentLevel + 1}
              </Text>
            </View>
            <Text style={{ fontSize: 24 }}>⭐</Text>
          </View>
          <View style={{ marginTop: Spacing.sm }}>
            <ProgressBar
              progress={levelProgress.progress}
              color={Colors.primaryText}
              trackColor={Colors.primaryLight}
              height={10}
              showPercent
              animated
            />
          </View>
        </Card>

        {/* Actions */}
        <View style={styles.actions}>
          {isReview ? (
            <PrimaryButton label="← Back" onPress={handleBack} variant="primary" />
          ) : nextExercise ? (
            <PrimaryButton label={`Next: ${nextExercise.title} →`} onPress={handleNextExercise} variant="primary" />
          ) : (
            <PrimaryButton label="Finish Workout 🎉" onPress={handleBack} variant="primary" />
          )}

          <PrimaryButton
            label="📤 Share Result"
            onPress={handleShare}
            variant="ghost"
            style={{ marginTop: Spacing.sm }}
          />

          {!isReview && nextExercise && (
            <PrimaryButton
              label="Back to Home"
              onPress={handleBack}
              variant="ghost"
              style={{ marginTop: Spacing.sm }}
            />
          )}
        </View>
      </Animated.View>
      </ScrollView>
      <ConfettiBurst active={hasCelebration} count={confettiCount} />
    </View>
  );
}

function StatCard({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <Card variant="elevated" style={statStyles.card} padding="md">
      <Text style={statStyles.icon}>{icon}</Text>
      <Text style={statStyles.value}>{value}</Text>
      <Text style={statStyles.label}>{label}</Text>
    </Card>
  );
}

function bestStreak(questions: { isCorrect: boolean }[]): number {
  let best = 0;
  let current = 0;
  for (const r of questions) {
    if (r.isCorrect) { current++; best = Math.max(best, current); }
    else current = 0;
  }
  return best;
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.md },
  topBack: {
    position: 'absolute',
    left: Spacing.md,
    zIndex: 10,
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  topBackText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.textSecondary },
  heroSection: { alignItems: 'center', marginBottom: Spacing.xl, gap: Spacing.sm },
  gradeBadge: {
    width: 96,
    height: 96,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.md,
  },
  gradeText: {
    fontSize: 52,
    fontWeight: FontWeight.extrabold,
    lineHeight: 60,
  },
  gradeLabel: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    marginTop: 4,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
  },
  scoreValue: {
    fontSize: 52,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    letterSpacing: -2,
    lineHeight: 58,
  },
  scoreUnit: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    paddingBottom: 8,
  },
  xpBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  xpText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.primaryText,
  },
  difficultyBadge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  difficultyText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.5,
  },
  bestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
  },
  bestBannerNew: {
    backgroundColor: Colors.successLight,
    borderColor: `${Colors.success}60`,
  },
  bestBannerNormal: {
    backgroundColor: Colors.surfaceAlt,
    borderColor: Colors.border,
  },
  bestBannerEmoji: { fontSize: 30 },
  bestBannerTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.extrabold,
    color: Colors.successText,
  },
  bestBannerTitleMuted: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.text,
  },
  bestBannerBody: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  card: { marginBottom: Spacing.md },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
  },
  thresholdValue: {
    fontSize: 44,
    fontWeight: FontWeight.bold,
    color: Colors.primaryText,
    marginTop: Spacing.xs,
  },
  thresholdUnit: { fontSize: FontSize.lg, color: Colors.textMuted, fontWeight: FontWeight.semibold },
  thresholdCaption: { fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 19 },
  challengeRow: {
    marginTop: Spacing.md,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    gap: 2,
  },
  challengeLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  challengeDetail: { fontSize: FontSize.sm, color: Colors.textSecondary },
  accuracyFraction: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  breakdownTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  breakdownCard: { marginBottom: Spacing.lg, overflow: 'hidden' },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    gap: Spacing.sm,
  },
  breakdownBorder: { borderTopWidth: 1, borderTopColor: Colors.border },
  resultDot: { width: 8, height: 8, borderRadius: 4 },
  dotGreen: { backgroundColor: Colors.success },
  dotRed: { backgroundColor: Colors.error },
  breakdownMain: { flex: 1, gap: 2 },
  breakdownQ: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
  },
  breakdownAnswers: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  breakdownAnswer: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.successText,
  },
  breakdownWrong: {
    fontSize: FontSize.sm,
    color: Colors.errorText,
    fontWeight: FontWeight.medium,
  },
  breakdownRight: { alignItems: 'flex-end', minWidth: 48 },
  breakdownTime: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  breakdownPts: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.primaryText,
  },
  // ── Level up ──
  levelUpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1.5,
    borderColor: `${Colors.primary}40`,
    gap: Spacing.sm,
  },
  levelUpEmoji: { fontSize: 28 },
  levelUpText: { flex: 1 },
  levelUpTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.extrabold,
    color: Colors.primaryText,
  },
  levelUpSub: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  levelBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  levelBadgeText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.white,
  },
  // ── Exercise-level unlock banner (per-exercise progression) ──
  unlockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.successLight,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1.5,
    borderColor: `${Colors.success}40`,
    gap: Spacing.sm,
  },
  unlockEmoji: { fontSize: 28 },
  unlockText: { flex: 1 },
  unlockTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.extrabold,
    color: Colors.successText,
  },
  unlockSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  unlockBadge: {
    backgroundColor: Colors.successStrong,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  unlockBadgeText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.white },
  // ── Achievements ──
  achievementsSection: { marginBottom: Spacing.sm },
  achievementsTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  achievementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1.5,
    gap: Spacing.sm,
  },
  achievementIcon: { fontSize: 26 },
  achievementInfo: { flex: 1 },
  achievementTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  achievementDesc: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  rarityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  rarityText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.5,
  },
  // ── Difficulty change ──
  difficultyChangeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1.5,
    gap: Spacing.sm,
  },
  difficultyChangeUp: {
    backgroundColor: Colors.primaryLight,
    borderColor: `${Colors.primary}40`,
  },
  difficultyChangeDown: {
    backgroundColor: Colors.successLight,
    borderColor: `${Colors.success}40`,
  },
  difficultyChangeEmoji: { fontSize: 28 },
  difficultyChangeText: { flex: 1 },
  difficultyChangeTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.text,
  },
  difficultyChangeSub: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  // ── Mistakes review ──
  mistakesSection: { marginBottom: Spacing.md },
  mistakesTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  mistakeCard: {
    backgroundColor: Colors.errorLight,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: `${Colors.error}30`,
  },
  mistakePrompt: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    marginBottom: 4,
  },
  mistakeContext: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: 6,
    fontStyle: 'italic',
  },
  mistakeRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    flexWrap: 'wrap',
  },
  mistakeWrong: {
    fontSize: FontSize.sm,
    color: Colors.errorText,
    fontWeight: FontWeight.bold,
  },
  mistakeCorrect: {
    fontSize: FontSize.sm,
    color: Colors.successText,
    fontWeight: FontWeight.bold,
  },
  mistakeRule: {
    fontSize: FontSize.sm,
    color: Colors.primaryText,
    marginTop: 6,
    fontWeight: FontWeight.medium,
  },
  // ── Level progress ──
  xpProgressSub: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  // ── Actions ──
  actions: { gap: 0 },
});

const statStyles = StyleSheet.create({
  card: { width: '47.5%', alignItems: 'center', gap: 4 },
  icon: { fontSize: 22 },
  value: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    marginTop: 2,
  },
  label: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: FontWeight.medium },
});
