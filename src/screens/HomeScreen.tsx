import React, { useEffect, useRef, useState } from 'react';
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
import { useAuthStore } from '../store/authStore';
import { useWorkoutStore, DAILY_WORKOUT_COUNT } from '../store/workoutStore';
import { useProgressStore, getLevelProgress, ACHIEVEMENTS, RARITY_COLORS } from '../store/progressStore';
import { RootStackParamList } from '../types';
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
import { getCategoryColor, dailyBonusXp, getTodayDateStr } from '../utils/workoutScheduler';
import { getEngineForDomain, getEngine } from '../utils/engines';
import { getPrimaryFocus } from '../utils/insightsEngine';
import { DOMAIN_META, DOMAIN_ORDER } from '../constants/domains';
import ChoiceAnswer from './exercises/interactions/ChoiceAnswer';
import type { DailyPuzzle } from '../store/workoutStore';
import { useEventLogStore } from '../store/eventLogStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const user = useAuthStore((s) => s.user);
  const getTodaysWorkout = useWorkoutStore((s) => s.getTodaysWorkout);
  const ensureDailyPuzzle = useWorkoutStore((s) => s.ensureDailyPuzzle);
  const { xp, level, brainScore, streak, xpEarnedToday, unlockedAchievements, domains, baselineScores, sessionHistory, bonusClaimedDate, claimDailyBonus, puzzleSolvedDate, solveDailyPuzzle, checkAndUpdateStreak } =
    useProgressStore();

  useEffect(() => {
    checkAndUpdateStreak();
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

  const workout = getTodaysWorkout({ count: DAILY_WORKOUT_COUNT, domains, baselineScores, recentDomains });
  const playedDomains = DOMAIN_ORDER.filter((d) => domains[d].sessions > 0 || baselineScores[d] != null);

  const coachFocus = getPrimaryFocus({ domains, baselineScores, history: sessionHistory, streak });
  const handleTrainFocus = () => {
    if (!coachFocus) return;
    const engine = getEngineForDomain(coachFocus.domain);
    if (!engine) return;
    navigation.navigate('ExerciseGame', {
      difficulty: domains[coachFocus.domain].adaptiveDifficulty,
      exerciseType: engine.meta.type,
      source: 'coach',
    });
  };
  const completedCount = workout.exercises.filter((e) => e.completed).length;
  const totalCount = workout.exercises.length;
  const allDone = completedCount === totalCount;
  const xpTotal = workout.exercises.reduce((sum, e) => sum + e.xpReward, 0);
  const levelProgress = getLevelProgress(xp);

  const todayKey = getTodayDateStr();
  const bonusReward = dailyBonusXp(todayKey);
  const bonusClaimedToday = bonusClaimedDate === todayKey;

  const PUZZLE_REWARD = 40;
  const puzzle = ensureDailyPuzzle();
  const puzzleSolved = puzzleSolvedDate === todayKey;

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
        <StatCard icon="🧠" value={`${brainScore}`} label="Brain Score" color={Colors.primaryLight} textColor={Colors.primary} />
        <StatCard icon="🔥" value={`${streak}`} label="Day Streak" color="#FFF4E0" textColor={Colors.warning} />
        <StatCard icon="⚡" value={`${xpEarnedToday}`} label="XP Today" color={Colors.accentLight} textColor={Colors.accent} />
      </View>

      {/* Level progress */}
      <Card variant="elevated" style={styles.sectionCard}>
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

      {/* Variable-reward bonus (revealed on workout completion) */}
      {allDone && (
        <BonusCard
          claimed={bonusClaimedToday}
          reward={bonusReward}
          onClaim={() => claimDailyBonus(bonusReward)}
        />
      )}

      {/* Brain Coach */}
      {coachFocus && (
        <View style={styles.coachCard}>
          <Text style={styles.coachKicker}>🧠 BRAIN COACH</Text>
          <Text style={styles.coachTitle}>
            Today's focus: {DOMAIN_META[coachFocus.domain].label}
          </Text>
          <Text style={styles.coachBody}>
            It's your lowest domain at {coachFocus.score}
            {coachFocus.projected && coachFocus.projected > coachFocus.score
              ? ` — a few sessions could lift it to ~${coachFocus.projected}.`
              : '.'}
          </Text>
          <TouchableOpacity style={styles.coachBtn} onPress={handleTrainFocus} activeOpacity={0.85}>
            <Text style={styles.coachBtnText}>Train {DOMAIN_META[coachFocus.domain].label} →</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Puzzle of the Day */}
      <PuzzleCard
        puzzle={puzzle}
        solved={puzzleSolved}
        reward={PUZZLE_REWARD}
        onSolve={() => solveDailyPuzzle(PUZZLE_REWARD)}
      />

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

      {/* Today's Workout list */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Today's Workouts</Text>
        <Text style={styles.sectionCount}>{completedCount}/{totalCount}</Text>
      </View>

      {workout.exercises.map((exercise) => (
        <ExerciseItem
          key={exercise.id}
          exercise={exercise}
          onPress={() => handleStartExercise(exercise)}
        />
      ))}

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
  return (
    <TouchableOpacity style={styles.workoutBanner} activeOpacity={0.85} onPress={onStartNext}>
      <View style={styles.workoutBannerLeft}>
        <Text style={styles.workoutBannerTitle}>
          {completed === 0 ? "Start Today's Workout" : 'Continue Workout'}
        </Text>
        <Text style={styles.workoutBannerSub}>
          {completed === 0
            ? `${total} exercises · ${xpTotal} XP available`
            : `${completed}/${total} done · ${xpTotal} XP available`}
        </Text>
        <View style={styles.workoutProgressTrack}>
          <View style={[styles.workoutProgressFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </View>
      <View style={styles.workoutBannerBtn}>
        <Text style={styles.workoutBannerBtnText}>▶</Text>
      </View>
    </TouchableOpacity>
  );
}

function WorkoutCompleteBanner({ totalXp, exerciseCount }: { totalXp: number; exerciseCount: number }) {
  return (
    <View style={styles.completeBanner}>
      <Text style={styles.completeEmoji}>🎉</Text>
      <View style={styles.completeBannerText}>
        <Text style={styles.completeBannerTitle}>Workout Complete!</Text>
        <Text style={styles.completeBannerSub}>{exerciseCount} exercises · +{totalXp} XP earned</Text>
      </View>
      <View style={styles.completeCheck}>
        <Text style={{ fontSize: 18, color: Colors.success }}>✓</Text>
      </View>
    </View>
  );
}

function ExerciseItem({
  exercise,
  onPress,
}: {
  exercise: AssignedExercise;
  onPress: () => void;
}) {
  const catColor = getCategoryColor(exercise.category);
  const reviewable = exercise.completed && !!exercise.result;
  const inert = exercise.completed && !exercise.result;
  return (
    <TouchableOpacity activeOpacity={inert ? 1 : 0.8} onPress={onPress} disabled={inert}>
      <Card variant="default" style={styles.exerciseCard} padding="md">
        <View style={styles.exerciseRow}>
          <View style={[styles.exerciseIconWrap, { backgroundColor: `${catColor}18` }]}>
            <Text style={{ fontSize: 22 }}>{exercise.icon}</Text>
          </View>
          <View style={styles.exerciseInfo}>
            <View style={styles.exerciseTopRow}>
              <Text style={[styles.exerciseName, exercise.completed && styles.exerciseNameDone]}>
                {exercise.title}
              </Text>
              <DifficultyPill difficulty={exercise.difficulty} />
            </View>
            <Text style={styles.exerciseMeta}>{exercise.durationMinutes} min · +{exercise.xpReward} XP</Text>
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
  );
}

function DifficultyPill({ difficulty }: { difficulty: string }) {
  const color =
    difficulty === 'beginner' ? Colors.accent
    : difficulty === 'easy' ? Colors.success
    : difficulty === 'medium' ? Colors.warning
    : Colors.error;
  return (
    <View style={[styles.difficultyPill, { backgroundColor: `${color}18` }]}>
      <Text style={[styles.difficultyPillText, { color }]}>{difficulty.toUpperCase()}</Text>
    </View>
  );
}

function StatCard({
  icon, value, label, color, textColor,
}: { icon: string; value: string; label: string; color: string; textColor: string }) {
  return (
    <View style={[styles.statCard, { backgroundColor: color }]}>
      <Text style={{ fontSize: 20 }}>{icon}</Text>
      <Text style={[styles.statValue, { color: textColor }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function BonusCard({ claimed, reward, onClaim }: { claimed: boolean; reward: number; onClaim: () => void }) {
  return (
    <View style={styles.bonusCard}>
      <Text style={styles.bonusEmoji}>🎁</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.bonusTitle}>{claimed ? 'Bonus claimed!' : 'Mystery bonus unlocked'}</Text>
        <Text style={styles.bonusBody}>
          {claimed ? `+${reward} XP added today 🎉` : "You finished today's workout — open your reward"}
        </Text>
      </View>
      {!claimed && (
        <TouchableOpacity style={styles.bonusBtn} onPress={onClaim} activeOpacity={0.85}>
          <Text style={styles.bonusBtnText}>Open</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function PuzzleCard({
  puzzle,
  solved,
  reward,
  onSolve,
}: {
  puzzle: DailyPuzzle;
  solved: boolean;
  reward: number;
  onSolve: () => void;
}) {
  const [wrong, setWrong] = useState(false);
  const logManualSession = useEventLogStore((s) => s.logManualSession);
  const shownAtRef = useRef(Date.now());
  const loggedRef = useRef(false);
  const engine = getEngine(puzzle.exerciseType);
  const prompt = puzzle.question.prompt ?? puzzle.question.displayText;
  const showQuestionLine = puzzle.question.displayText !== prompt;

  // Log the first attempt only (correct or not) so the dataset reflects genuine
  // first-try accuracy — retries after a miss aren't re-logged.
  const logAttempt = (choice: string, isCorrect: boolean) => {
    if (loggedRef.current) return;
    loggedRef.current = true;
    logManualSession({
      source: 'puzzle',
      exerciseType: engine.meta.type,
      domain: engine.meta.domain,
      interaction: engine.meta.interaction,
      startDifficulty: 'hard',
      startedAtMs: shownAtRef.current,
      questions: [
        {
          index: 0,
          prompt,
          correctAnswer: engine.correctAnswerLabel(puzzle.question),
          userAnswer: engine.formatUserAnswer(choice),
          isCorrect,
          responseTimeMs: Date.now() - shownAtRef.current,
          timeLimitMs: 0,
          difficulty: 'hard',
          pointsEarned: isCorrect ? reward : 0,
        },
      ],
    });
  };

  if (solved) {
    return (
      <View style={styles.puzzleCard}>
        <Text style={styles.puzzleKicker}>🧩 PUZZLE OF THE DAY</Text>
        <Text style={styles.puzzleSolved}>Solved! +{reward} XP 🎉 — back tomorrow.</Text>
      </View>
    );
  }

  return (
    <View style={styles.puzzleCard}>
      <Text style={styles.puzzleKicker}>🧩 PUZZLE OF THE DAY · +{reward} XP</Text>
      <Text style={styles.puzzlePrompt}>{prompt}</Text>
      {showQuestionLine && <Text style={styles.puzzleQuestion}>{puzzle.question.displayText}</Text>}
      <View style={{ marginTop: Spacing.sm }}>
        <ChoiceAnswer
          choices={puzzle.question.choices ?? []}
          onPick={(c) => {
            const correct = engine.isCorrect(puzzle.question, c);
            logAttempt(c, correct);
            if (correct) {
              setWrong(false);
              onSolve();
            } else {
              setWrong(true);
            }
          }}
        />
      </View>
      {wrong && <Text style={styles.puzzleWrong}>Not quite — try again!</Text>}
    </View>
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

  coachCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: Colors.primaryLight,
    ...Shadow.sm,
  },
  coachKicker: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.extrabold,
    color: Colors.primary,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  coachTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.text },
  coachBody: { fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 20, marginTop: 4, marginBottom: Spacing.md },
  coachBtn: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  coachBtnText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.white },

  bonusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: '#F3E8FF',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: '#D8B4FE',
  },
  bonusEmoji: { fontSize: 28 },
  bonusTitle: { fontSize: FontSize.md, fontWeight: FontWeight.extrabold, color: '#7C3AED' },
  bonusBody: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  bonusBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  bonusBtnText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.white },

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
  puzzlePrompt: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.text },
  puzzleQuestion: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    marginTop: 4,
    textAlign: 'center',
  },
  puzzleSolved: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: '#C2410C' },
  puzzleWrong: { fontSize: FontSize.sm, color: Colors.error, fontWeight: FontWeight.medium, marginTop: Spacing.sm, textAlign: 'center' },
  statCard: { flex: 1, padding: Spacing.md, borderRadius: Radius.lg, alignItems: 'center', gap: 4 },
  statValue: { fontSize: FontSize.xl, fontWeight: FontWeight.extrabold, marginTop: 2 },
  statLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: FontWeight.medium, textAlign: 'center' },

  workoutBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadow.md,
  },
  workoutBannerLeft: { flex: 1, marginRight: Spacing.sm },
  workoutBannerTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.white },
  workoutBannerSub: { fontSize: FontSize.sm, color: 'rgba(255,255,255,0.75)', marginTop: 2, marginBottom: Spacing.sm },
  workoutProgressTrack: { height: 4, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 2, overflow: 'hidden' },
  workoutProgressFill: { height: 4, backgroundColor: Colors.white, borderRadius: 2 },
  workoutBannerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  workoutBannerBtnText: { fontSize: 18, color: Colors.white },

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
