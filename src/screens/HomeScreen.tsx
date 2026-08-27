import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuthStore } from '../store/authStore';
import { useWorkoutStore, DAILY_WORKOUT_COUNT } from '../store/workoutStore';
import { getPuzzleType } from '../utils/puzzleGenerator';
import { useProgressStore, getLevelProgress, ACHIEVEMENTS, RARITY_COLORS } from '../store/progressStore';
import { ExerciseType, RootStackParamList } from '../types';
import { AssignedExercise } from '../types/workout';
import {
  Colors,
  FontSize,
  FontWeight,
  Spacing,
  Radius,
  Shadow,
} from '../constants/theme';
import Card from '../components/Card';
import ProgressBar from '../components/ProgressBar';
import { getTodayDateStr } from '../utils/workoutScheduler';
import { getEngine, getEnginesForDomain, getAvailableEngines } from '../utils/engines';
import { DOMAIN_META, DOMAIN_ORDER } from '../constants/domains';
import { pickClosestToUnlock, summarizeBlockers } from '../utils/closestToUnlock';
import { levelToLegacyDifficulty } from '../utils/engines/levelSpec';
import { getProgression } from '../utils/engines/progressions';
import { findRustySkills, RustySkill } from '../utils/rustySkills';
import { hapticSelection } from '../utils/haptics';
import { useEntranceAnimation, useBounceAnimation } from '../utils/animations';
import { preloadSounds } from '../utils/sound';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const user = useAuthStore((s) => s.user);
  const getTodaysWorkout = useWorkoutStore((s) => s.getTodaysWorkout);
  const { xp, level, brainScore, streak, xpEarnedToday, unlockedAchievements, domains, baselineScores, sessionHistory, exerciseLevels, puzzleSolvedDate, lastBenchmarkDate, checkAndUpdateStreak, setExerciseLevel } =
    useProgressStore();

  useEffect(() => {
    checkAndUpdateStreak();
    preloadSounds();
  }, []);

  // Domains trained yesterday → deprioritised today (rotation).
  const yesterdayStr = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const recentDomains = Array.from(
    new Set(sessionHistory.filter((r) => r.date === yesterdayStr).map((r) => r.domain))
  );

  const workout = getTodaysWorkout({ count: DAILY_WORKOUT_COUNT, domains, baselineScores, recentDomains, exerciseLevels });
  const playedDomains = DOMAIN_ORDER.filter((d) => domains[d].sessions > 0 || baselineScores[d] != null);

  const completedCount = workout.exercises.filter((e) => e.completed).length;
  const totalCount = workout.exercises.length;
  const allDone = completedCount === totalCount;
  const xpTotal = workout.exercises.reduce((sum, e) => sum + e.xpReward, 0);
  const levelProgress = getLevelProgress(xp);

  const todayKey = getTodayDateStr();
  const puzzleSolved = puzzleSolvedDate === todayKey;

  // Weekly check-in is due if never done or ≥7 days since the last one.
  const benchmarkDue = (() => {
    if (!lastBenchmarkDate) return true;
    const days = (Date.parse(todayKey) - Date.parse(lastBenchmarkDate)) / 86_400_000;
    return days >= 7;
  })();

  // Closest exercise to unlocking its next level (cross-progression scan).
  const closest = pickClosestToUnlock(sessionHistory, exerciseLevels);
  const handleStartClosest = () => {
    if (!closest) return;
    setExerciseLevel(closest.exerciseType, closest.currentLevel);
    navigation.navigate('ExerciseGame', {
      exerciseType: closest.exerciseType,
      difficulty: levelToLegacyDifficulty(closest.progression, closest.currentLevel),
      level: closest.currentLevel,
    });
  };

  const rustySkills = findRustySkills(sessionHistory, exerciseLevels, todayKey);
  const handleStartRusty = (skill: RustySkill) => {
    hapticSelection();
    setExerciseLevel(skill.exerciseType, skill.currentLevel);
    const prog = getProgression(skill.exerciseType);
    navigation.navigate('ExerciseGame', {
      exerciseType: skill.exerciseType,
      difficulty: prog ? levelToLegacyDifficulty(prog, skill.currentLevel) : 'medium',
      level: skill.currentLevel,
    });
  };

  // Last 3 achievements for preview strip
  const recentAchievements = [...unlockedAchievements]
    .sort((a, b) => (a.unlockedAt > b.unlockedAt ? -1 : 1))
    .slice(0, 3);

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const handleStartExercise = (ex: AssignedExercise) => {
    if (ex.completed) {
      // Re-view this exercise's stats (if we stored a full result for it).
      if (ex.result) {
        navigation.navigate('Results', { sessionResult: ex.result, review: true });
      }
      return;
    }
    navigation.navigate('ExerciseGame', {
      difficulty: ex.difficulty,
      exerciseType: ex.exerciseType,
      workoutDate: workout.date,
      workoutExerciseId: ex.id,
      mix: true,
      // When the scheduler assigned a level (exercise has a registered
      // progression), pass it through so the engine reads its vector and the
      // session counts toward that level's mastery criteria.
      level: ex.level,
    });
  };

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Greeting */}
      <View style={styles.greetingRow}>
        <View>
          <Text style={styles.greeting}>{greeting()},</Text>
          <Text style={styles.name}>{user?.name?.split(' ')[0] ?? 'Trainer'} 👋</Text>
        </View>
        <View style={styles.levelPill}>
          <Text style={styles.levelPillText}>⭐ Lv.{level}</Text>
        </View>
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <StatCard icon="🧠" value={`${brainScore}`} label="Brain Score" color={Colors.primaryLight} textColor={Colors.primary} delay={0} />
        <StatCard icon="🔥" value={`${streak}`} label="Day Streak" color="#FFF4E0" textColor={Colors.warning} delay={80} />
        <StatCard icon="⚡" value={`${xpEarnedToday}`} label="XP Today" color={Colors.accentLight} textColor={Colors.accent} delay={160} />
      </View>

      {/* Level progress */}
      <Card variant="elevated" style={styles.sectionCard} animated animationDelay={200}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.cardTitle}>Level {level}</Text>
            <Text style={styles.cardSubtitle}>
              {levelProgress.xpInLevel.toLocaleString()} / {levelProgress.xpNeeded.toLocaleString()} XP to Level {level + 1}
            </Text>
          </View>
          <View style={styles.xpBadge}>
            <Text style={styles.xpBadgeText}>⚡ {xp.toLocaleString()} XP</Text>
          </View>
        </View>
        <View style={{ marginTop: Spacing.md }}>
          <ProgressBar
            progress={levelProgress.progress}
            color={Colors.primary}
            trackColor={Colors.primaryLight}
            height={10}
            showPercent
            animated
          />
        </View>
      </Card>

      {/* Daily Workout banner */}
      {allDone ? (
        <WorkoutCompleteBanner totalXp={xpTotal} exerciseCount={totalCount} />
      ) : (
        <WorkoutProgressBanner
          completed={completedCount}
          total={totalCount}
          xpTotal={xpTotal}
          onStartNext={() => {
            const next = workout.exercises.find((e) => !e.completed);
            if (next) handleStartExercise(next);
          }}
        />
      )}

      {/* Daily Skill Marathon — cross-anchor challenge, once per day. */}
      <MarathonCard navigation={navigation} />

      {/* Closest to unlocking the next level — cross-progression scan. */}
      {closest && (
        <TouchableOpacity style={styles.closestCard} onPress={handleStartClosest} activeOpacity={0.85}>
          <Text style={styles.closestEmoji}>{closest.nextLevel.isBoss ? '👑' : '🔓'}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.closestEyebrow}>CLOSEST TO UNLOCK</Text>
            <Text style={styles.closestTitle} numberOfLines={1}>
              {getEngine(closest.exerciseType).meta.title} · {closest.nextLevel.label}
            </Text>
            <View style={styles.closestProgressTrack}>
              <View style={[styles.closestProgressFill, { width: `${Math.round(closest.progressToNext * 100)}%` }]} />
            </View>
            {closest.blockers.length > 0 && (
              <Text style={styles.closestBlockers} numberOfLines={1}>
                {summarizeBlockers(closest.blockers)}
              </Text>
            )}
          </View>
          <Text style={styles.closestChevron}>›</Text>
        </TouchableOpacity>
      )}

      {/* Rusty skills — haven't been practised in 5+ days */}
      {rustySkills.length > 0 && (
        <View style={styles.rustySection}>
          <Text style={styles.rustyTitle}>🧹 Getting Rusty</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rustyScroll}>
            {rustySkills.map((skill) => (
              <TouchableOpacity
                key={skill.exerciseType}
                style={styles.rustyChip}
                onPress={() => handleStartRusty(skill)}
                activeOpacity={0.85}
              >
                <Text style={styles.rustyIcon}>{skill.icon}</Text>
                <Text style={styles.rustyName} numberOfLines={1}>{skill.title}</Text>
                <Text style={styles.rustyDays}>{skill.daysSinceLastPlay}d ago</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Weekly check-in intentionally omitted from Home — too cluttered.
          The benchmark screen is still navigable from Profile / Analytics. */}

      {/* Puzzle of the Day */}
      <PuzzleCard solved={puzzleSolved} onOpen={() => navigation.navigate('Puzzle')} />

      {/* Today's Workout list */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Today's Workouts</Text>
        <Text style={styles.sectionCount}>{completedCount}/{totalCount}</Text>
      </View>

      {workout.exercises.map((exercise, i) => (
        <ExerciseItem
          key={exercise.id}
          exercise={exercise}
          onPress={() => handleStartExercise(exercise)}
          index={i}
        />
      ))}

      {/* Cognitive domains */}
      {playedDomains.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Cognitive Domains</Text>
          </View>
          <View style={styles.domainStrip}>
            {playedDomains.map((d) => {
              const stat = domains[d];
              const meta = DOMAIN_META[d];
              return (
                <View key={d} style={styles.domainChip}>
                  <Text style={styles.domainChipIcon}>{meta.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <View style={styles.domainChipTop}>
                      <Text style={styles.domainChipLabel}>{meta.label}</Text>
                      <Text style={[styles.domainChipScore, { color: meta.color }]}>{stat.score}</Text>
                    </View>
                    <View style={styles.domainTrack}>
                      <View style={[styles.domainFill, { width: `${stat.score}%`, backgroundColor: meta.color }]} />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* Achievement preview */}
      {recentAchievements.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Achievements</Text>
            <Text style={styles.sectionCountAlt}>{unlockedAchievements.length} unlocked</Text>
          </View>
          <View style={styles.achievementStrip}>
            {recentAchievements.map(({ id }) => {
              const meta = ACHIEVEMENTS[id];
              const colors = RARITY_COLORS[meta.rarity];
              return (
                <View
                  key={id}
                  style={[styles.achievementChip, { backgroundColor: colors.bg, borderColor: colors.border }]}
                >
                  <Text style={styles.achievementChipIcon}>{meta.icon}</Text>
                  <Text style={[styles.achievementChipTitle, { color: colors.text }]}>{meta.title}</Text>
                </View>
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function WorkoutProgressBanner({
  completed,
  total,
  xpTotal,
  onStartNext,
}: {
  completed: number;
  total: number;
  xpTotal: number;
  onStartNext: () => void;
}) {
  const progress = total > 0 ? completed / total : 0;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.05, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <TouchableOpacity style={styles.workoutBanner} activeOpacity={0.9} onPress={onStartNext}>
      <View style={styles.workoutBannerLeft}>
        <Text style={styles.workoutKicker}>💪 DAILY TRAINING</Text>
        <Text style={styles.workoutBannerTitle}>
          {completed === 0 ? "Start today's exercises" : 'Continue training'}
        </Text>
        <Text style={styles.workoutBannerSub}>
          {completed === 0
            ? `${total} mixed sessions · ${xpTotal} XP up for grabs`
            : `${completed}/${total} done · ${xpTotal} XP available`}
        </Text>
        <View style={styles.workoutProgressTrack}>
          <View style={[styles.workoutProgressFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </View>
      <Animated.View style={[styles.workoutBannerBtn, { transform: [{ scale: pulseAnim }] }]}>
        <Text style={styles.workoutBannerBtnText}>▶</Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

function WorkoutCompleteBanner({ totalXp, exerciseCount }: { totalXp: number; exerciseCount: number }) {
  const bounceStyle = useBounceAnimation(true, 1.1);
  return (
    <Animated.View style={[styles.completeBanner, bounceStyle]}>
      <Text style={styles.completeEmoji}>🎉</Text>
      <View style={styles.completeBannerText}>
        <Text style={styles.completeBannerTitle}>Workout Complete!</Text>
        <Text style={styles.completeBannerSub}>{exerciseCount} exercises · +{totalXp} XP earned</Text>
      </View>
      <View style={styles.completeCheck}>
        <Text style={{ fontSize: 18, color: Colors.success }}>✓</Text>
      </View>
    </Animated.View>
  );
}

function ExerciseItem({
  exercise,
  onPress,
  index = 0,
}: {
  exercise: AssignedExercise;
  onPress: () => void;
  index?: number;
}) {
  const animStyle = useEntranceAnimation(300 + index * 100);
  const domain = getEngine(exercise.exerciseType).meta.domain;
  const dMeta = DOMAIN_META[domain];
  const gameCount = getEnginesForDomain(domain).length;
  const reviewable = exercise.completed && !!exercise.result;
  const inert = exercise.completed && !exercise.result;
  return (
    <Animated.View style={animStyle}>
      <TouchableOpacity activeOpacity={inert ? 1 : 0.8} onPress={onPress} disabled={inert}>
        <Card variant="default" style={styles.exerciseCard} padding="md">
        <View style={styles.exerciseRow}>
          <View style={[styles.exerciseIconWrap, { backgroundColor: `${dMeta.color}18` }]}>
            <Text style={{ fontSize: 22 }}>{dMeta.icon}</Text>
          </View>
          <View style={styles.exerciseInfo}>
            <View style={styles.exerciseTopRow}>
              <Text style={[styles.exerciseName, exercise.completed && styles.exerciseNameDone]}>
                {dMeta.label}
              </Text>
              <DifficultyPill difficulty={exercise.difficulty} />
            </View>
            <Text style={styles.exerciseMeta}>
              {gameCount > 1 ? `Mix of ${gameCount} games · ` : ''}+{exercise.xpReward} XP
            </Text>
          </View>
          <View style={[styles.exerciseStatus, exercise.completed && styles.exerciseStatusDone]}>
            <Text style={{ fontSize: 14, color: exercise.completed ? Colors.success : Colors.primary }}>
              {exercise.completed ? '✓' : '▶'}
            </Text>
          </View>
        </View>
        {exercise.completed && exercise.score !== undefined && (
          <View style={styles.scoreRow}>
            <Text style={styles.scoreLabel}>
              Score: <Text style={styles.scoreValue}>{exercise.score.toLocaleString()} pts</Text>
            </Text>
            {reviewable && <Text style={styles.viewStats}>View stats ›</Text>}
          </View>
        )}
        </Card>
      </TouchableOpacity>
    </Animated.View>
  );
}

// Workout exercises don't have a player-picked level (they're scheduled by
// the coach with whatever target the player can handle next). Rather than
// exposing the internal beginner/easy/medium/hard knob — which would compete
// with the Train-tab level system — we just label these as "Adaptive" so the
// player knows the workout will calibrate itself.
function DifficultyPill(_props: { difficulty: string }) {
  return (
    <View style={[styles.difficultyPill, { backgroundColor: `${Colors.primary}18` }]}>
      <Text style={[styles.difficultyPillText, { color: Colors.primary }]}>ADAPTIVE</Text>
    </View>
  );
}

function StatCard({
  icon, value, label, color, textColor, delay = 0,
}: { icon: string; value: string; label: string; color: string; textColor: string; delay?: number }) {
  const animStyle = useEntranceAnimation(delay);
  return (
    <Animated.View style={[styles.statCard, { backgroundColor: color }, animStyle]}>
      <Text style={{ fontSize: 20 }}>{icon}</Text>
      <Text style={[styles.statValue, { color: textColor }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Animated.View>
  );
}

const PUZZLE_NAMES: Record<string, string> = { 'number-cross': 'Number Grid', anagram: 'Anagram Challenge', logic: 'Logic Puzzle' };
const PUZZLE_EMOJIS: Record<string, string> = { 'number-cross': '🔢', anagram: '🔤', logic: '🧩' };

/**
 * Daily Skill Marathon card — a once-per-day cross-anchor challenge. Rotates
 * through all 5 anchors at each engine's current level. The player's "come
 * back daily" hook: one big cross-domain workout that ties the whole app
 * together and grows the streak.
 */
function MarathonCard({ navigation }: { navigation: Nav }) {
  const { lastMarathonDate, marathonStreak, exerciseLevels } = useProgressStore();
  const today = getTodayDateStr();
  const doneToday = lastMarathonDate === today;
  // A streak is "live" as long as the last marathon was today or yesterday.
  // Once you miss a day the store resets to 0 on the next completion, so
  // we simply gate the display on the streak value itself.
  const streakBadge = marathonStreak > 1 ? `🔥 ${marathonStreak}-day streak` : null;

  // Build a per-engine level lookup so the game screen knows what level to
  // launch each anchor at. When the player hasn't touched an anchor yet, we
  // default to level 1 for that engine.
  const marathonLevels = Object.fromEntries(
    getAvailableEngines().map((e) => [
      e.meta.type,
      exerciseLevels[e.meta.type]?.currentLevel ?? 1,
    ]),
  ) as Partial<Record<ExerciseType, number>>;

  const handleStart = () => {
    if (doneToday) return;
    const anchors = getAvailableEngines();
    if (anchors.length === 0) return;
    // First anchor is the nominal exerciseType (analytics + engine pool
    // ordering). The game screen expands to all anchors when marathon=true.
    const first = anchors[0];
    navigation.navigate('ExerciseGame', {
      exerciseType: first.meta.type,
      difficulty: 'medium',
      marathon: true,
      marathonLevels,
      source: 'marathon',
    });
  };

  if (doneToday) {
    return (
      <View style={styles.marathonCardDone}>
        <Text style={styles.marathonEmoji}>🏁</Text>
        <View style={{ flex: 1 }}>
          <View style={styles.marathonHeaderRow}>
            <Text style={styles.marathonEyebrow}>DAILY MARATHON</Text>
            {streakBadge && <Text style={styles.marathonStreakBadge}>{streakBadge}</Text>}
          </View>
          <Text style={styles.marathonDoneText}>
            Completed today — come back tomorrow to keep the streak alive.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <TouchableOpacity style={styles.marathonCard} onPress={handleStart} activeOpacity={0.9}>
      <Text style={styles.marathonEmoji}>🏁</Text>
      <View style={{ flex: 1 }}>
        <View style={styles.marathonHeaderRow}>
          <Text style={styles.marathonEyebrow}>DAILY MARATHON</Text>
          {streakBadge && <Text style={styles.marathonStreakBadge}>{streakBadge}</Text>}
        </View>
        <Text style={styles.marathonTitle}>All 5 anchors · your current level</Text>
        <Text style={styles.marathonSub}>
          {marathonStreak > 0
            ? `Keep the ${marathonStreak}-day streak going · Math, Memory, Attention, Reasoning, Language.`
            : 'One round each of Math, Memory, Attention, Reasoning, Language.'}
        </Text>
      </View>
      <Text style={styles.marathonChevron}>▶</Text>
    </TouchableOpacity>
  );
}

function PuzzleCard({ solved, onOpen }: { solved: boolean; onOpen: () => void }) {
  const todayType = getPuzzleType(getTodayDateStr());
  if (solved) {
    return (
      <View style={styles.puzzleCard}>
        <Text style={styles.puzzleKicker}>🧩 PUZZLE OF THE DAY</Text>
        <Text style={styles.puzzleSolved}>Solved today 🎉 — a fresh challenge unlocks tomorrow.</Text>
      </View>
    );
  }

  return (
    <TouchableOpacity style={styles.puzzleCard} onPress={onOpen} activeOpacity={0.85}>
      <Text style={styles.puzzleKicker}>{PUZZLE_EMOJIS[todayType] ?? '🧩'} PUZZLE OF THE DAY</Text>
      <Text style={styles.puzzlePrompt}>{PUZZLE_NAMES[todayType] ?? 'Daily Puzzle'}</Text>
      <Text style={styles.puzzleQuestion}>
        A unique brain teaser every day — 3 minutes on the clock, 50 XP if you solve it.
      </Text>
      <View style={styles.puzzleCta}>
        <Text style={styles.puzzleCtaText}>Take the challenge →</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.md },

  greetingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  greeting: { fontSize: FontSize.md, color: Colors.textSecondary },
  name: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text, marginTop: 2 },
  levelPill: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  levelPillText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.primary },

  statsRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md },

  benchmarkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  benchmarkEmoji: { fontSize: 28 },
  benchmarkTitle: { fontSize: FontSize.md, fontWeight: FontWeight.extrabold, color: Colors.primary },
  benchmarkBody: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  benchmarkChevron: { fontSize: 28, color: Colors.primary, fontWeight: FontWeight.bold },
  marathonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: '#FFF4E0',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: `${Colors.warning}60`,
  },
  marathonCardDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  marathonEmoji: { fontSize: 28 },
  marathonEyebrow: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.warning,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  marathonHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: 2,
  },
  marathonStreakBadge: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.warning,
    letterSpacing: 0.2,
  },
  marathonTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.text,
  },
  marathonSub: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  marathonDoneText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
    marginTop: 2,
  },
  marathonChevron: {
    fontSize: 20,
    color: Colors.warning,
    fontWeight: FontWeight.bold,
  },
  closestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.successLight,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: `${Colors.success}40`,
  },
  closestEmoji: { fontSize: 28 },
  closestEyebrow: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.success,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  closestTitle: { fontSize: FontSize.md, fontWeight: FontWeight.extrabold, color: Colors.text },
  closestProgressTrack: {
    marginTop: 6,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  closestProgressFill: { height: 5, backgroundColor: Colors.success },
  closestBlockers: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4 },
  closestChevron: { fontSize: 28, color: Colors.success, fontWeight: FontWeight.bold },
  puzzleCard: {
    backgroundColor: '#FFF7ED',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: '#FED7AA',
  },
  puzzleKicker: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.extrabold,
    color: '#C2410C',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  puzzlePrompt: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.text, marginTop: 2 },
  puzzleQuestion: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 4, lineHeight: 19 },
  puzzleSolved: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: '#C2410C' },
  puzzleCta: { marginTop: Spacing.sm, alignSelf: 'flex-start' },
  puzzleCtaText: { fontSize: FontSize.sm, fontWeight: FontWeight.extrabold, color: '#C2410C' },
  statCard: { flex: 1, padding: Spacing.md, borderRadius: Radius.lg, alignItems: 'center', gap: 4 },
  statValue: { fontSize: FontSize.xl, fontWeight: FontWeight.extrabold, marginTop: 2 },
  statLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: FontWeight.medium, textAlign: 'center' },

  workoutBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primary,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    ...Shadow.lg,
  },
  workoutBannerLeft: { flex: 1, marginRight: Spacing.md },
  workoutKicker: { fontSize: FontSize.xs, fontWeight: FontWeight.extrabold, color: 'rgba(255,255,255,0.85)', letterSpacing: 1, marginBottom: 4 },
  workoutBannerTitle: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.white },
  workoutBannerSub: { fontSize: FontSize.md, color: 'rgba(255,255,255,0.8)', marginTop: 4, marginBottom: Spacing.md },
  workoutProgressTrack: { height: 7, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 4, overflow: 'hidden' },
  workoutProgressFill: { height: 7, backgroundColor: Colors.white, borderRadius: 4 },
  workoutBannerBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  workoutBannerBtnText: { fontSize: 26, color: Colors.white },

  completeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.successLight,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: `${Colors.success}40`,
    gap: Spacing.sm,
  },
  completeEmoji: { fontSize: 28 },
  completeBannerText: { flex: 1 },
  completeBannerTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.success },
  completeBannerSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  completeCheck: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.successLight,
    borderWidth: 2,
    borderColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },

  sectionCard: { marginBottom: Spacing.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.semibold, color: Colors.text },
  cardSubtitle: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  xpBadge: { backgroundColor: Colors.primaryLight, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.full },
  xpBadgeText: { fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: Colors.primary },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
  },
  sectionTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.semibold, color: Colors.text },
  sectionCount: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.primary,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  sectionCountAlt: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },

  exerciseCard: { marginBottom: Spacing.sm },
  exerciseRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  exerciseIconWrap: { width: 48, height: 48, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  exerciseInfo: { flex: 1 },
  exerciseTopRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexWrap: 'wrap' },
  exerciseName: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  exerciseNameDone: { color: Colors.textMuted, textDecorationLine: 'line-through' },
  exerciseMeta: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  exerciseStatus: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseStatusDone: { backgroundColor: Colors.successLight },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  scoreLabel: { fontSize: FontSize.sm, color: Colors.textSecondary },
  scoreValue: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.primary },
  viewStats: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.primary },
  difficultyPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: Radius.full },
  difficultyPillText: { fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 0.4 },

  domainStrip: { gap: Spacing.sm, marginBottom: Spacing.md },
  domainChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  domainChipIcon: { fontSize: 20 },
  domainChipTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  domainChipLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.text },
  domainChipScore: { fontSize: FontSize.sm, fontWeight: FontWeight.extrabold },
  domainTrack: { height: 5, backgroundColor: Colors.surfaceAlt, borderRadius: 3, overflow: 'hidden' },
  domainFill: { height: 5, borderRadius: 3 },

  rustySection: { marginBottom: Spacing.md },
  rustyTitle: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.warning, letterSpacing: 0.3, marginBottom: Spacing.sm },
  rustyScroll: { flexDirection: 'row' },
  rustyChip: {
    backgroundColor: '#FFF4E0',
    borderRadius: Radius.lg,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    marginRight: Spacing.sm,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#FED7AA',
    minWidth: 90,
  },
  rustyIcon: { fontSize: 22 },
  rustyName: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold, color: Colors.text, maxWidth: 80 },
  rustyDays: { fontSize: FontSize.xs, color: Colors.warning, fontWeight: FontWeight.bold },
  achievementStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.md },
  achievementChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1.5,
  },
  achievementChipIcon: { fontSize: 16 },
  achievementChipTitle: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
});
