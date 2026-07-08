import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CognitiveDomain, Difficulty, ExerciseType, SessionResult } from '../types';
import { getAdaptiveDifficulty } from '../utils/difficultyEngine';
import { getEngine } from '../utils/engines';
import { getProgression } from '../utils/engines/progressions';
import { assessUnlock, MasterySessionLike } from '../utils/masteryEngine';
import { getLevelFromXP } from '../constants/levels';
import type { AchievementId, UnlockedAchievement } from '../constants/achievements';
import { ExerciseLevelState, migrateProgressStore } from './progressMigration';

export type { ExerciseLevelState } from './progressMigration';
export { migrateProgressStore } from './progressMigration';

// Re-exported for backwards compatibility — the catalogs now live in pure
// modules (src/constants/levels.ts, src/constants/achievements.ts) so the docs
// site can import them as a single source of truth.
export { getLevelFromXP, getLevelProgress, LEVEL_THRESHOLDS } from '../constants/levels';
export { ACHIEVEMENTS, RARITY_COLORS, ACHIEVEMENT_ORDER } from '../constants/achievements';
export type {
  AchievementId,
  AchievementRarity,
  AchievementMeta,
  UnlockedAchievement,
} from '../constants/achievements';

// ─── Session history record (analytics) ──────────────────────────────────────

export interface SessionRecord {
  date: string;             // YYYY-MM-DD
  exerciseType: ExerciseType;
  domain: CognitiveDomain;
  accuracy: number;         // 0–1
  avgResponseTimeMs: number;
  totalScore: number;
  xpEarned: number;         // after streak bonus
  difficulty: string;
  completedAt: string;
  /** Level the session was played at; absent on legacy records. */
  level?: number;
  /** Hints surfaced or used during the session; absent = unknown. */
  hintsUsed?: number;
  /** True when the session was a boss-round level. */
  isBossRound?: boolean;
}

// ─── Per-exercise-type level state ───────────────────────────────────────────

// `ExerciseLevelState` is defined in ./progressMigration and re-exported above.

export interface PendingExerciseUnlock {
  type: ExerciseType;
  fromLevel: number;
  toLevel: number;
}

/**
 * Per-(exercise, level) best-ever record. Powers the Candy-Crush-style stars
 * shown on the Train ladder and gives the player a permanent "beat your best"
 * loop on every level, even the ones they already unlocked.
 *
 * Star rules:
 *   ★     : the level was cleared at least once (any accuracy > 0)
 *   ★★    : best accuracy on this level is ≥ 0.80
 *   ★★★  : best accuracy on this level is ≥ 0.95
 */
export interface LevelBest {
  bestScore: number;
  bestAccuracy: number;
  bestAvgResponseTimeMs: number;
  stars: 0 | 1 | 2 | 3;
  plays: number;
  lastPlayedAt: string; // ISO
}

/** Compute the star tier for a given best-accuracy value. */
export function starsForAccuracy(bestAccuracy: number): 0 | 1 | 2 | 3 {
  if (bestAccuracy >= 0.95) return 3;
  if (bestAccuracy >= 0.8) return 2;
  if (bestAccuracy > 0) return 1;
  return 0;
}

/**
 * Total stars earned across every level of a single exercise. Uses the
 * per-level star tier (0–3) merged in via `mergeLevelBest`.
 */
export function totalStarsForExercise(
  bestPerLevel: Partial<Record<ExerciseType, Record<number, LevelBest>>>,
  type: ExerciseType,
): number {
  const bucket = bestPerLevel[type];
  if (!bucket) return 0;
  return Object.values(bucket).reduce((sum, b) => sum + b.stars, 0);
}

/** Merge one session's outcome into a level's best-ever record. */
export function mergeLevelBest(prev: LevelBest | undefined, result: SessionResult): LevelBest {
  const bestScore = Math.max(prev?.bestScore ?? 0, result.totalScore);
  const bestAccuracy = Math.max(prev?.bestAccuracy ?? 0, result.accuracy);
  const bestAvg = prev?.bestAvgResponseTimeMs
    ? Math.min(prev.bestAvgResponseTimeMs, result.avgResponseTimeMs)
    : result.avgResponseTimeMs;
  return {
    bestScore,
    bestAccuracy,
    bestAvgResponseTimeMs: bestAvg,
    stars: starsForAccuracy(bestAccuracy),
    plays: (prev?.plays ?? 0) + 1,
    lastPlayedAt: result.completedAt,
  };
}

// ─── Per-domain cognitive stats ──────────────────────────────────────────────

export interface DomainStat {
  score: number;                  // 0–100 rolling EMA of accuracy in this domain
  sessions: number;               // sessions completed in this domain
  bestAccuracy: number;           // 0–1
  lastPlayed: string | null;      // YYYY-MM-DD
  adaptiveDifficulty: Difficulty; // per-domain recommended difficulty
}

export const COGNITIVE_DOMAINS: CognitiveDomain[] = [
  'speed',
  'memory',
  'attention',
  'reasoning',
  'language',
];

function emptyDomainStat(): DomainStat {
  return { score: 50, sessions: 0, bestAccuracy: 0, lastPlayed: null, adaptiveDifficulty: 'beginner' };
}

function initDomains(): Record<CognitiveDomain, DomainStat> {
  return COGNITIVE_DOMAINS.reduce((acc, d) => {
    acc[d] = emptyDomainStat();
    return acc;
  }, {} as Record<CognitiveDomain, DomainStat>);
}

/**
 * Aggregate brain score = mean of scores across "active" domains — those that
 * have been played OR calibrated via the baseline test.
 */
function aggregateBrainScore(
  domains: Record<CognitiveDomain, DomainStat>,
  baselineScores: Partial<Record<CognitiveDomain, number>> = {}
): number {
  const active = COGNITIVE_DOMAINS
    .map((d) => ({ stat: domains[d], baselined: baselineScores[d] != null }))
    .filter(({ stat, baselined }) => stat && (stat.sessions > 0 || baselined))
    .map(({ stat }) => stat);
  if (active.length === 0) return 50;
  return Math.round(active.reduce((sum, s) => sum + s.score, 0) / active.length);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function applyStreakBonus(baseXP: number, streak: number): number {
  // +10% per streak day, capped at +100% at streak 10+
  const multiplier = 1 + Math.min(streak - 1, 9) * 0.1;
  return Math.round(baseXP * multiplier);
}

// ─── Cloud sync snapshot ──────────────────────────────────────────────────────

/** The persisted/syncable slice of progress (no transient fields, no actions). */
export interface ProgressSnapshot {
  xp: number;
  level: number;
  brainScore: number;
  streak: number;
  recoveryShields: number;
  lastActiveDate: string | null;
  totalExercisesCompleted: number;
  bestAccuracy: number;
  fastestAvgResponseTimeMs: number;
  xpEarnedToday: number;
  xpEarnedTodayDate: string | null;
  sessionHistory: SessionRecord[];
  domains: Record<CognitiveDomain, DomainStat>;
  /** Per-exercise-type level state; only populated for types with a progression. */
  exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>>;
  /**
   * Per-(exercise, level) best-ever record. Keyed by exercise type, then by
   * level number (as a numeric key — stored as string in JSON). Enables the
   * "beat your best" loop and the Candy-Crush-style ⭐ ⭐⭐ ⭐⭐⭐ shown on
   * each level of the Train ladder.
   */
  bestPerLevel: Partial<Record<ExerciseType, Record<number, LevelBest>>>;
  unlockedAchievements: UnlockedAchievement[];
  baselineCompleted: boolean;
  baselineScores: Partial<Record<CognitiveDomain, number>>;  // starting-point snapshot
  puzzleSolvedDate: string | null;  // YYYY-MM-DD the daily puzzle was solved
  lastBenchmarkDate: string | null; // YYYY-MM-DD of the last weekly check-in
  lastMarathonDate: string | null;  // YYYY-MM-DD of the last Daily Marathon completed
  /**
   * Consecutive-day count for the Daily Marathon. Increments when the player
   * finishes a marathon *the day after* the last one. Resets to 1 on a gap
   * (missed day). Separate from the general daily play streak — this is
   * specifically for the cross-anchor daily challenge.
   */
  marathonStreak: number;
  researchConsent: boolean;     // opted in to contribute anonymised session data
  updatedAt: number;            // ms epoch of last change — used to resolve sync conflicts
}

// ─── Store interface ──────────────────────────────────────────────────────────

interface ProgressState {
  xp: number;
  level: number;
  brainScore: number;
  streak: number;
  recoveryShields: number;
  lastActiveDate: string | null;
  totalExercisesCompleted: number;
  bestAccuracy: number;
  fastestAvgResponseTimeMs: number;
  xpEarnedToday: number;
  xpEarnedTodayDate: string | null;
  unlockedAchievements: UnlockedAchievement[];

  sessionHistory: SessionRecord[];
  domains: Record<CognitiveDomain, DomainStat>;
  exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>>;
  /**
   * Per-(exercise, level) best-ever record. Keyed by exercise type, then by
   * level number (as a numeric key — stored as string in JSON). Enables the
   * "beat your best" loop and the Candy-Crush-style ⭐ ⭐⭐ ⭐⭐⭐ shown on
   * each level of the Train ladder.
   */
  bestPerLevel: Partial<Record<ExerciseType, Record<number, LevelBest>>>;
  baselineCompleted: boolean;
  baselineScores: Partial<Record<CognitiveDomain, number>>;
  puzzleSolvedDate: string | null;
  lastBenchmarkDate: string | null;
  lastMarathonDate: string | null;
  marathonStreak: number;
  researchConsent: boolean;
  updatedAt: number;

  // Transient — cleared after ResultsScreen reads them
  pendingLevelUps: number;
  pendingAchievements: AchievementId[];
  pendingDifficultyChange: { from: Difficulty; to: Difficulty } | null;
  pendingExerciseUnlocks: PendingExerciseUnlock[];
  /**
   * The just-played session's before/after comparison against the player's
   * previous best on this (exercise, level). Powers the "🎉 New best!" or
   * "10 short of your best" line on Results, plus the confetti trigger.
   * Absent for sessions with no `level` (legacy workouts).
   */
  pendingBestDelta: {
    exerciseType: ExerciseType;
    level: number;
    previousBestScore: number;
    newBestScore: number;
    sessionScore: number;
    isNewBest: boolean;
    previousStars: 0 | 1 | 2 | 3;
    newStars: 0 | 1 | 2 | 3;
    isNewStarTier: boolean;
    /** First time this level was ever cleared (previous plays === 0). */
    isFirstClear: boolean;
  } | null;

  recordExercise: (result: SessionResult) => void;
  checkAndUpdateStreak: () => void;
  clearPending: () => void;
  hydrateFromCloud: (snapshot: ProgressSnapshot) => void;
  applyBaseline: (scores: Partial<Record<CognitiveDomain, number>>) => void;
  solveDailyPuzzle: (amount: number) => void;
  setResearchConsent: (value: boolean) => void;
  markBenchmarkDone: () => void;
  /** Stamp today as the day the Daily Marathon was completed. */
  markMarathonDone: () => void;
  /** Set the active level for an exercise type. No-ops above highestUnlocked. */
  setExerciseLevel: (type: ExerciseType, level: number) => void;
  /** Reset all progress to a clean slate (e.g. on sign-out). */
  reset: () => void;
}

/** A clean-slate set of progress data (no actions) — used at init and on reset. */
function freshProgressState() {
  return {
    xp: 0,
    level: 1,
    brainScore: 50,
    streak: 0,
    recoveryShields: 0,
    lastActiveDate: null as string | null,
    totalExercisesCompleted: 0,
    bestAccuracy: 0,
    fastestAvgResponseTimeMs: 0,
    xpEarnedToday: 0,
    xpEarnedTodayDate: null as string | null,
    unlockedAchievements: [] as UnlockedAchievement[],
    sessionHistory: [] as SessionRecord[],
    domains: initDomains(),
    exerciseLevels: {} as Partial<Record<ExerciseType, ExerciseLevelState>>,
    bestPerLevel: {} as Partial<Record<ExerciseType, Record<number, LevelBest>>>,
    baselineCompleted: false,
    baselineScores: {} as Partial<Record<CognitiveDomain, number>>,
    puzzleSolvedDate: null as string | null,
    lastBenchmarkDate: null as string | null,
    lastMarathonDate: null as string | null,
    marathonStreak: 0,
    researchConsent: false,
    updatedAt: 0,
    pendingLevelUps: 0,
    pendingAchievements: [] as AchievementId[],
    pendingDifficultyChange: null as { from: Difficulty; to: Difficulty } | null,
    pendingExerciseUnlocks: [] as PendingExerciseUnlock[],
    pendingBestDelta: null as ProgressState['pendingBestDelta'],
  };
}

/** Extract the syncable snapshot from full store state. */
export function getProgressSnapshot(s: ProgressState): ProgressSnapshot {
  return {
    xp: s.xp,
    level: s.level,
    brainScore: s.brainScore,
    streak: s.streak,
    recoveryShields: s.recoveryShields,
    lastActiveDate: s.lastActiveDate,
    totalExercisesCompleted: s.totalExercisesCompleted,
    bestAccuracy: s.bestAccuracy,
    fastestAvgResponseTimeMs: s.fastestAvgResponseTimeMs,
    xpEarnedToday: s.xpEarnedToday,
    xpEarnedTodayDate: s.xpEarnedTodayDate,
    sessionHistory: s.sessionHistory,
    domains: s.domains,
    exerciseLevels: s.exerciseLevels,
    bestPerLevel: s.bestPerLevel,
    unlockedAchievements: s.unlockedAchievements,
    baselineCompleted: s.baselineCompleted,
    baselineScores: s.baselineScores,
    puzzleSolvedDate: s.puzzleSolvedDate,
    lastBenchmarkDate: s.lastBenchmarkDate,
    lastMarathonDate: s.lastMarathonDate,
    marathonStreak: s.marathonStreak,
    researchConsent: s.researchConsent,
    updatedAt: s.updatedAt,
  };
}

export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
      ...freshProgressState(),

      recordExercise: (result: SessionResult) => {
        const state = get();
        const today = todayStr();
        const yesterday = yesterdayStr();
        const domain = getEngine(result.exerciseType).meta.domain;

        // ── Streak ────────────────────────────────────────────────────────────
        let newStreak = state.streak;
        let newShields = state.recoveryShields;

        if (state.lastActiveDate === today) {
          // Already played today — streak unchanged
        } else if (state.lastActiveDate === null || state.lastActiveDate === yesterday) {
          newStreak = state.streak + 1;
          // Award a recovery shield every 7 consecutive days (max 2 banked)
          if (newStreak % 7 === 0) {
            newShields = Math.min(2, state.recoveryShields + 1);
          }
        } else {
          // Missed one or more days
          newStreak = 1;
        }

        // ── XP with streak multiplier ─────────────────────────────────────────
        const bonusXP = applyStreakBonus(result.xpEarned, newStreak);
        const newXP = state.xp + bonusXP;
        const oldLevel = getLevelFromXP(state.xp);
        const newLevel = getLevelFromXP(newXP);
        const levelUps = Math.max(0, newLevel - oldLevel);

        // ── Today XP tracking ──────────────────────────────────────────────────
        const newXpToday =
          state.xpEarnedTodayDate === today
            ? state.xpEarnedToday + bonusXP
            : bonusXP;

        // ── Global stats ───────────────────────────────────────────────────────
        const newCount = state.totalExercisesCompleted + 1;
        const newBestAccuracy = Math.max(state.bestAccuracy, result.accuracy);
        const newFastest =
          state.fastestAvgResponseTimeMs === 0
            ? result.avgResponseTimeMs
            : Math.min(state.fastestAvgResponseTimeMs, result.avgResponseTimeMs);

        // ── Session history ──────────────────────────────────────────────────────
        const newRecord: SessionRecord = {
          date: today,
          exerciseType: result.exerciseType,
          domain,
          accuracy: result.accuracy,
          avgResponseTimeMs: result.avgResponseTimeMs,
          totalScore: result.totalScore,
          xpEarned: bonusXP,
          difficulty: result.difficulty,
          completedAt: result.completedAt,
          level: result.level,
          hintsUsed: result.hintsUsed,
          isBossRound: result.isBossRound,
        };
        const newHistory = [...state.sessionHistory, newRecord].slice(-200);

        // ── Per-domain update ────────────────────────────────────────────────────
        const prevDomain = state.domains[domain] ?? emptyDomainStat();
        const newDomainScore = Math.min(
          100,
          Math.round(prevDomain.score * 0.65 + result.accuracy * 100 * 0.35)
        );
        const domainHistory = newHistory.filter((r) => r.domain === domain);
        const newDomainAdaptive = getAdaptiveDifficulty(domainHistory, prevDomain.adaptiveDifficulty);
        const newDomains: Record<CognitiveDomain, DomainStat> = {
          ...state.domains,
          [domain]: {
            score: newDomainScore,
            sessions: prevDomain.sessions + 1,
            bestAccuracy: Math.max(prevDomain.bestAccuracy, result.accuracy),
            lastPlayed: today,
            adaptiveDifficulty: newDomainAdaptive,
          },
        };
        const newBrainScore = aggregateBrainScore(newDomains, state.baselineScores);

        const newDifficultyChange: { from: Difficulty; to: Difficulty } | null =
          newDomainAdaptive !== prevDomain.adaptiveDifficulty
            ? { from: prevDomain.adaptiveDifficulty, to: newDomainAdaptive }
            : null;

        // ── Level unlock evaluation ──────────────────────────────────────────────
        // Skipped (no-op) for exercise types that don't have a progression
        // registered — keeps current behaviour for unmigrated exercises.
        let newExerciseLevels = state.exerciseLevels;
        let newExerciseUnlocks = state.pendingExerciseUnlocks;
        const progression = getProgression(result.exerciseType);
        if (progression) {
          const prev =
            state.exerciseLevels[result.exerciseType] ??
            { highestUnlocked: 1, currentLevel: 1 };
          const playedLevel = result.level ?? prev.currentLevel;
          const masterySessions: MasterySessionLike[] = newHistory
            .filter((r) => r.exerciseType === result.exerciseType)
            .map((r) => ({
              level: r.level ?? prev.currentLevel,
              accuracy: r.accuracy,
              avgResponseTimeMs: r.avgResponseTimeMs,
              hintsUsed: r.hintsUsed,
              isBossRound: r.isBossRound,
            }));
          const assessment = assessUnlock(progression, playedLevel, masterySessions);
          const nextHighest = Math.max(prev.highestUnlocked, assessment.highestUnlocked);
          // Auto-advance the active level only when the player was already at
          // the previous ceiling — never demote a player who chose to revisit
          // an earlier level.
          const nextCurrent =
            nextHighest > prev.highestUnlocked && prev.currentLevel === prev.highestUnlocked
              ? nextHighest
              : prev.currentLevel;
          if (nextHighest > prev.highestUnlocked) {
            newExerciseUnlocks = [
              ...state.pendingExerciseUnlocks,
              { type: result.exerciseType, fromLevel: prev.highestUnlocked, toLevel: nextHighest },
            ];
          }
          newExerciseLevels = {
            ...state.exerciseLevels,
            [result.exerciseType]: { highestUnlocked: nextHighest, currentLevel: nextCurrent },
          };
        }

        // ── Per-level best (Candy-Crush-style star system) ─────────────────────
        // Every session updates the per-(exercise, level) best record so the
        // Train ladder can render stars and personal bests. Skipped only for
        // legacy sessions with no explicit `level` field.
        let newBestPerLevel = state.bestPerLevel;
        let newBestDelta: ProgressState['pendingBestDelta'] = null;
        if (result.level != null) {
          const typeBucket = state.bestPerLevel[result.exerciseType] ?? {};
          const prevBest = typeBucket[result.level];
          const merged = mergeLevelBest(prevBest, result);
          newBestPerLevel = {
            ...state.bestPerLevel,
            [result.exerciseType]: {
              ...typeBucket,
              [result.level]: merged,
            },
          };
          // Snapshot the before/after for the Results screen. `previousBestScore`
          // is 0 on first clear — Results uses `isFirstClear` to word its copy
          // ("First clear!" vs "New best!"). Star-tier change is computed off
          // the merged (post-session) star value so it fires exactly when the
          // player crosses 80% or 95% accuracy for the first time.
          const previousStars = prevBest?.stars ?? 0;
          newBestDelta = {
            exerciseType: result.exerciseType,
            level: result.level,
            previousBestScore: prevBest?.bestScore ?? 0,
            newBestScore: merged.bestScore,
            sessionScore: result.totalScore,
            isNewBest: result.totalScore >= merged.bestScore
              && result.totalScore > (prevBest?.bestScore ?? 0),
            previousStars,
            newStars: merged.stars,
            isNewStarTier: merged.stars > previousStars,
            isFirstClear: (prevBest?.plays ?? 0) === 0,
          };
        }

        // ── Achievements ───────────────────────────────────────────────────────
        const unlockedIds = new Set(state.unlockedAchievements.map((a) => a.id));
        const newlyUnlocked: AchievementId[] = [];

        const check = (id: AchievementId, condition: boolean) => {
          if (condition && !unlockedIds.has(id)) {
            newlyUnlocked.push(id);
            unlockedIds.add(id);
          }
        };

        check('first_workout', newCount >= 1);
        check('streak_3',      newStreak >= 3);
        check('streak_7',      newStreak >= 7);
        check('streak_30',     newStreak >= 30);
        check('accuracy_90',   result.accuracy >= 0.9);
        check('accuracy_100',  result.accuracy >= 1.0);
        check('speed_demon',   result.avgResponseTimeMs > 0 && result.avgResponseTimeMs < 2000);
        check('xp_1000',       newXP >= 1000);
        check('xp_5000',       newXP >= 5000);
        check('level_5',       newLevel >= 5);
        check('level_10',      newLevel >= 10);
        check('workouts_10',   newCount >= 10);

        set({
          xp: newXP,
          level: newLevel,
          brainScore: newBrainScore,
          streak: newStreak,
          recoveryShields: newShields,
          lastActiveDate: today,
          totalExercisesCompleted: newCount,
          bestAccuracy: newBestAccuracy,
          fastestAvgResponseTimeMs: newFastest,
          xpEarnedToday: newXpToday,
          xpEarnedTodayDate: today,
          sessionHistory: newHistory,
          domains: newDomains,
          exerciseLevels: newExerciseLevels,
          bestPerLevel: newBestPerLevel,
          pendingBestDelta: newBestDelta,
          updatedAt: Date.now(),
          unlockedAchievements: [
            ...state.unlockedAchievements,
            ...newlyUnlocked.map((id) => ({ id, unlockedAt: new Date().toISOString() })),
          ],
          pendingLevelUps: levelUps,
          pendingAchievements: newlyUnlocked,
          pendingDifficultyChange: newDifficultyChange,
          pendingExerciseUnlocks: newExerciseUnlocks,
        });
      },

      checkAndUpdateStreak: () => {
        const { lastActiveDate, recoveryShields } = get();
        if (!lastActiveDate) return;

        const today = todayStr();
        const yesterday = yesterdayStr();
        if (lastActiveDate === today || lastActiveDate === yesterday) return;

        // Streak broke — use a shield if available, otherwise reset
        if (recoveryShields > 0) {
          set({ lastActiveDate: yesterday, recoveryShields: recoveryShields - 1, updatedAt: Date.now() });
        } else {
          set({ streak: 0, updatedAt: Date.now() });
        }
      },

      clearPending: () => set({
        pendingLevelUps: 0,
        pendingAchievements: [],
        pendingDifficultyChange: null,
        pendingExerciseUnlocks: [],
        pendingBestDelta: null,
      }),

      hydrateFromCloud: (snapshot) => set({
        xp: snapshot.xp,
        level: snapshot.level,
        brainScore: snapshot.brainScore,
        streak: snapshot.streak,
        recoveryShields: snapshot.recoveryShields,
        lastActiveDate: snapshot.lastActiveDate,
        totalExercisesCompleted: snapshot.totalExercisesCompleted,
        bestAccuracy: snapshot.bestAccuracy,
        fastestAvgResponseTimeMs: snapshot.fastestAvgResponseTimeMs,
        xpEarnedToday: snapshot.xpEarnedToday,
        xpEarnedTodayDate: snapshot.xpEarnedTodayDate,
        sessionHistory: snapshot.sessionHistory ?? [],
        // Merge over a full domain set so every domain key always exists.
        domains: { ...initDomains(), ...(snapshot.domains ?? {}) },
        exerciseLevels: snapshot.exerciseLevels ?? {},
        bestPerLevel: snapshot.bestPerLevel ?? {},
        unlockedAchievements: snapshot.unlockedAchievements ?? [],
        baselineCompleted: snapshot.baselineCompleted ?? false,
        baselineScores: snapshot.baselineScores ?? {},
        puzzleSolvedDate: snapshot.puzzleSolvedDate ?? null,
        lastBenchmarkDate: snapshot.lastBenchmarkDate ?? null,
        lastMarathonDate: snapshot.lastMarathonDate ?? null,
        marathonStreak: snapshot.marathonStreak ?? 0,
        researchConsent: snapshot.researchConsent ?? false,
        updatedAt: snapshot.updatedAt ?? Date.now(),
      }),

      setResearchConsent: (value) => set({ researchConsent: value, updatedAt: Date.now() }),

      markBenchmarkDone: () => set({ lastBenchmarkDate: todayStr(), updatedAt: Date.now() }),

      markMarathonDone: () => set((state) => {
        const today = todayStr();
        // Streak logic:
        //   - already done today: no change
        //   - done yesterday: +1
        //   - never done or gap: reset to 1
        if (state.lastMarathonDate === today) return state;
        const yesterday = yesterdayStr();
        const nextStreak = state.lastMarathonDate === yesterday
          ? state.marathonStreak + 1
          : 1;
        return {
          lastMarathonDate: today,
          marathonStreak: nextStreak,
          updatedAt: Date.now(),
        };
      }),

      setExerciseLevel: (type, level) => set((state) => {
        const prev = state.exerciseLevels[type] ?? { highestUnlocked: 1, currentLevel: 1 };
        // Never let the player select a level they haven't unlocked yet.
        const clamped = Math.max(1, Math.min(level, prev.highestUnlocked));
        if (clamped === prev.currentLevel) return state;
        return {
          exerciseLevels: {
            ...state.exerciseLevels,
            [type]: { ...prev, currentLevel: clamped },
          },
          updatedAt: Date.now(),
        };
      }),

      reset: () => set(freshProgressState()),

      solveDailyPuzzle: (amount) => set((state) => {
        const today = todayStr();
        if (state.puzzleSolvedDate === today) return state; // already solved today
        const newXP = state.xp + amount;
        const newXpToday = state.xpEarnedTodayDate === today ? state.xpEarnedToday + amount : amount;
        return {
          xp: newXP,
          level: getLevelFromXP(newXP),
          xpEarnedToday: newXpToday,
          xpEarnedTodayDate: today,
          puzzleSolvedDate: today,
          updatedAt: Date.now(),
        };
      }),

      applyBaseline: (scores) => set((state) => {
        const newDomains = { ...state.domains };
        (Object.keys(scores) as CognitiveDomain[]).forEach((d) => {
          const score = scores[d];
          if (score == null) return;
          newDomains[d] = { ...newDomains[d], score };
        });
        return {
          domains: newDomains,
          baselineScores: scores,
          baselineCompleted: true,
          brainScore: aggregateBrainScore(newDomains, scores),
          updatedAt: Date.now(),
        };
      }),
    }),
    {
      name: 'progress-store',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      migrate: migrateProgressStore,
      partialize: (s) => getProgressSnapshot(s),
    }
  )
);
