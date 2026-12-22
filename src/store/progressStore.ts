import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CognitiveDomain, Difficulty, ExerciseType, SessionResult } from '../types';
import { DIFFICULTY_ORDER, getAdaptiveDifficulty } from '../utils/difficultyEngine';
import { getEngine } from '../utils/engines';
import { getProgression } from '../utils/engines/progressions';
import { currentFactStats, masteredCount } from '../utils/factMastery';
import { getLevelFromXP } from '../constants/levels';
import type { AchievementId, UnlockedAchievement } from '../constants/achievements';
import { ExerciseLevelState, migrateProgressStore } from './progressMigration';
import { todayStr, yesterdayStr } from '../utils/dates';
import { OwnShare, SessionPart, ownShareOf, splitByExercise } from '../utils/sessionCredit';
import { DomainStats, aggregateBrainScore, creditDomain, emptyDomainStat, initDomains } from './progress/domains';
import { applyStreakBonus, nextStreakAfterActivity, resolveStreakBreak, applyRestDay } from './progress/streaks';
import { evaluateAchievements } from './progress/achievements';
import { evaluateLevelUnlock } from './progress/levelUnlocks';
import { applyLevelBest } from './progress/levelBests';
import { HISTORY_LIMIT } from './progress/mergeProgress';
import { track } from '../services/analytics';

export type { ExerciseLevelState } from './progressMigration';
export { migrateProgressStore } from './progressMigration';
export type { DomainStat } from './progress/domains';

// Re-exported for backwards compatibility: the catalogs live in pure modules
// (src/constants/levels.ts, src/constants/achievements.ts) with no React
// Native imports, so the unit tests can load them.
export { getLevelFromXP, getLevelProgress, LEVEL_THRESHOLDS } from '../constants/levels';
export { ACHIEVEMENTS, ACHIEVEMENT_ORDER } from '../constants/achievements';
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
  /**
   * How long the session actually took, in ms. Absent on records written
   * before this was carried through, the weekly report falls back to an
   * assumption for those rather than dropping them.
   */
  totalDurationMs?: number;
  /**
   * What each exercise contributed, set only when the session spanned several
   * domains (the Daily Marathon). `exerciseType` and `domain` above are then
   * just its label; see utils/sessionCredit for reading these.
   */
  parts?: SessionPart[];
  /**
   * In a Mix, how the launched exercise's own questions went: what counts
   * toward `level`. Absent on a Mix recorded before 22 December 2026, which
   * still counts as a whole.
   */
  ownShare?: OwnShare;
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
function starsForAccuracy(bestAccuracy: number): 0 | 1 | 2 | 3 {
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
  domains: DomainStats;
  /** Per-exercise-type level state; only populated for types with a progression. */
  exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>>;
  /**
   * Per-(exercise, level) best-ever record. Keyed by exercise type, then by
   * level number (as a numeric key, stored as string in JSON). Enables the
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
   * (missed day). Separate from the general daily play streak, this is
   * specifically for the cross-anchor daily challenge.
   */
  marathonStreak: number;
  researchConsent: boolean;     // opted in to share pseudonymous session data (tagged with the user id)
  updatedAt: number;            // ms epoch of last change, says which copy is newer when syncing
}

// ─── Store interface ──────────────────────────────────────────────────────────

interface ProgressState extends ProgressSnapshot {
  // Transient, cleared after ResultsScreen reads them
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

  /** Record a finished session. Returns the XP awarded, streak bonus included. */
  recordExercise: (result: SessionResult) => number;
  checkAndUpdateStreak: () => void;
  /**
   * Proactively spend a banked shield to cover today. Returns true if a rest
   * day was successfully applied, false if the player had no shields or had
   * already trained/rested today. Fires a `streak_extended` analytics event
   * so the rest is visible in the retention funnel.
   */
  takeRestDay: () => boolean;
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

/** A clean slate: what a new player starts with, and what a reset returns to. */
function freshSnapshot(): ProgressSnapshot {
  return {
    xp: 0,
    level: 1,
    brainScore: 50,
    streak: 0,
    recoveryShields: 0,
    lastActiveDate: null,
    totalExercisesCompleted: 0,
    bestAccuracy: 0,
    fastestAvgResponseTimeMs: 0,
    xpEarnedToday: 0,
    xpEarnedTodayDate: null,
    sessionHistory: [],
    domains: initDomains(),
    exerciseLevels: {},
    bestPerLevel: {},
    unlockedAchievements: [],
    baselineCompleted: false,
    baselineScores: {},
    puzzleSolvedDate: null,
    lastBenchmarkDate: null,
    lastMarathonDate: null,
    marathonStreak: 0,
    researchConsent: false,
    updatedAt: 0,
  };
}

const NOTHING_PENDING = {
  pendingLevelUps: 0,
  pendingAchievements: [],
  pendingDifficultyChange: null,
  pendingExerciseUnlocks: [],
  pendingBestDelta: null,
} satisfies Partial<ProgressState>;

/**
 * Every field that is saved and synced, read off `freshSnapshot` so there is
 * one list. The compiler makes that function name each field; a second,
 * hand-kept list here is how a new field ends up saved but never restored.
 */
const SNAPSHOT_FIELDS = Object.keys(freshSnapshot()) as (keyof ProgressSnapshot)[];

/** The snapshot fields `source` actually has a value for. */
function pickSnapshot(source: Partial<ProgressSnapshot>): Partial<ProgressSnapshot> {
  return Object.fromEntries(
    SNAPSHOT_FIELDS.filter((f) => source[f] !== undefined).map((f) => [f, source[f]]),
  );
}

/** Fill in what a document written before a field existed doesn't have. */
export function completeSnapshot(source: Partial<ProgressSnapshot>): ProgressSnapshot {
  return {
    ...freshSnapshot(),
    ...pickSnapshot(source),
    // Merge over a full domain set so every domain key always exists.
    domains: { ...initDomains(), ...(source.domains ?? {}) },
  };
}

/** Extract the syncable snapshot from full store state. */
export function getProgressSnapshot(s: ProgressSnapshot): ProgressSnapshot {
  return pickSnapshot(s) as ProgressSnapshot;
}

/**
 * XP earned on `today`. `xpEarnedToday` is only rewritten when XP is earned, so
 * on its own it still holds the last training day's total, however long ago.
 */
export function getXpToday(
  s: Pick<ProgressSnapshot, 'xpEarnedToday' | 'xpEarnedTodayDate'>,
  today: string,
): number {
  return s.xpEarnedTodayDate === today ? s.xpEarnedToday : 0;
}

export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
      ...freshSnapshot(),
      ...NOTHING_PENDING,

      recordExercise: (result: SessionResult) => {
        // Settle any missed days first, so a banked shield is spent on them.
        // Doing that only when Home mounts isn't enough: a phone can keep the
        // app suspended for days and hand it back on the same screen.
        get().checkAndUpdateStreak();
        const state = get();
        const today = todayStr();
        const yesterday = yesterdayStr();
        const domain = getEngine(result.exerciseType).meta.domain;

        // ── Streak ────────────────────────────────────────────────────────────
        const { streak: newStreak, recoveryShields: newShields } = nextStreakAfterActivity({
          streak: state.streak,
          recoveryShields: state.recoveryShields,
          lastActiveDate: state.lastActiveDate,
          today,
          yesterday,
        });

        // ── XP with streak multiplier ─────────────────────────────────────────
        const bonusXP = applyStreakBonus(result.xpEarned, newStreak);
        const newXP = state.xp + bonusXP;
        const oldLevel = getLevelFromXP(state.xp);
        const newLevel = getLevelFromXP(newXP);
        const levelUps = Math.max(0, newLevel - oldLevel);

        // ── Today XP tracking ──────────────────────────────────────────────────
        const newXpToday = getXpToday(state, today) + bonusXP;

        // ── Global stats ───────────────────────────────────────────────────────
        const newCount = state.totalExercisesCompleted + 1;
        const newBestAccuracy = Math.max(state.bestAccuracy, result.accuracy);
        const newFastest =
          state.fastestAvgResponseTimeMs === 0
            ? result.avgResponseTimeMs
            : Math.min(state.fastestAvgResponseTimeMs, result.avgResponseTimeMs);

        // ── Session history ──────────────────────────────────────────────────────
        const parts = splitByExercise(result.questions);
        const ownShare = ownShareOf(result);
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
          totalDurationMs: result.totalDurationMs,
          parts,
          ownShare,
        };
        const newHistory = [...state.sessionHistory, newRecord].slice(-HISTORY_LIMIT);

        // ── Per-domain update ────────────────────────────────────────────────────
        const newDomains: DomainStats = { ...state.domains };
        (parts ?? [{ domain, accuracy: result.accuracy, questions: null }]).forEach((credit) => {
          newDomains[credit.domain] = creditDomain(state.domains[credit.domain], credit, today);
        });

        // A handful of questions per domain is too thin to promote anyone on,
        // so a Marathon leaves the recommended difficulties where they were.
        let newDifficultyChange: { from: Difficulty; to: Difficulty } | null = null;
        if (!parts) {
          const from = (state.domains[domain] ?? emptyDomainStat()).adaptiveDifficulty;
          const domainHistory = newHistory.filter((r) => r.domain === domain && !r.parts);
          const to = getAdaptiveDifficulty(domainHistory, from);
          newDomains[domain].adaptiveDifficulty = to;
          if (to !== from) newDifficultyChange = { from, to };
        }
        const newBrainScore = aggregateBrainScore(newDomains, state.baselineScores);

        // ── Level unlock evaluation ──────────────────────────────────────────────
        // Skipped (no-op) for exercise types that don't have a progression
        // registered, keeps current behaviour for unmigrated exercises. Also
        // for a Marathon, which isn't a session on any one exercise's ladder.
        let newExerciseLevels = state.exerciseLevels;
        let newExerciseUnlocks = state.pendingExerciseUnlocks;
        const progression = parts ? undefined : getProgression(result.exerciseType);
        if (progression) {
          const historyForType = newHistory.filter((r) => r.exerciseType === result.exerciseType);
          const { levelState, newUnlock } = evaluateLevelUnlock({
            exerciseType: result.exerciseType,
            playedLevel: result.level,
            progression,
            prevState: state.exerciseLevels[result.exerciseType],
            historyForType,
            // Times Tables gates its top levels on the grid itself. Read
            // through the provider rather than importing the store, so this
            // stays testable without pulling AsyncStorage in.
            context: result.exerciseType === 'times-tables'
              ? { itemsMastered: masteredCount(currentFactStats()) }
              : undefined,
          });
          newExerciseLevels = {
            ...state.exerciseLevels,
            [result.exerciseType]: levelState,
          };
          if (newUnlock) newExerciseUnlocks = [...state.pendingExerciseUnlocks, newUnlock];
        }

        // ── Per-level best (Candy-Crush-style star system) ─────────────────────
        // Not for a Mix: only some of its score was earned at this level.
        const { bestPerLevel: newBestPerLevel, delta: newBestDelta } = ownShare
          ? { bestPerLevel: state.bestPerLevel, delta: null }
          : applyLevelBest(state.bestPerLevel, result);

        // ── Achievements ───────────────────────────────────────────────────────
        const alreadyUnlocked = new Set(state.unlockedAchievements.map((a) => a.id));
        const newlyUnlocked = evaluateAchievements(
          {
            totalExercisesCompleted: newCount,
            streak: newStreak,
            xp: newXP,
            level: newLevel,
            sessionAccuracy: result.accuracy,
            sessionAvgResponseTimeMs: result.avgResponseTimeMs,
          },
          alreadyUnlocked,
        );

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

        // ── Analytics ──────────────────────────────────────────────────────
        // Fire after `set` so a provider that inspects the store sees the
        // updated state. All events emit, providers filter/sample.
        track({
          type: 'session_complete',
          exerciseType: result.exerciseType,
          domain,
          difficulty: result.difficulty,
          level: result.level,
          accuracy: result.accuracy,
          avgResponseMs: result.avgResponseTimeMs,
          totalScore: result.totalScore,
          xpEarned: bonusXP,
          durationMs: result.totalDurationMs,
        });
        if (newDifficultyChange) {
          const { from, to } = newDifficultyChange;
          const isPromotion = DIFFICULTY_ORDER.indexOf(to) > DIFFICULTY_ORDER.indexOf(from);
          track({
            type: isPromotion ? 'difficulty_promoted' : 'difficulty_demoted',
            from,
            to,
            domain,
          });
        }
        for (const unlock of newExerciseUnlocks.slice(state.pendingExerciseUnlocks.length)) {
          track({
            type: 'level_unlocked',
            exerciseType: unlock.type,
            fromLevel: unlock.fromLevel,
            toLevel: unlock.toLevel,
          });
        }
        for (const id of newlyUnlocked) {
          track({ type: 'achievement_unlocked', id });
        }
        if (newStreak > state.streak) {
          track({ type: 'streak_extended', streak: newStreak });
        }
        return bonusXP;
      },

      takeRestDay: () => {
        const state = get();
        const patch = applyRestDay({
          streak: state.streak,
          recoveryShields: state.recoveryShields,
          lastActiveDate: state.lastActiveDate,
          today: todayStr(),
          yesterday: yesterdayStr(),
        });
        if (!patch) return false;
        set({ ...patch, updatedAt: Date.now() });
        track({ type: 'streak_extended', streak: patch.streak });
        return true;
      },

      checkAndUpdateStreak: () => {
        const state = get();
        const patch = resolveStreakBreak({
          streak: state.streak,
          recoveryShields: state.recoveryShields,
          lastActiveDate: state.lastActiveDate,
          today: todayStr(),
          yesterday: yesterdayStr(),
        });
        if (patch) {
          // Not a change the player made, so `updatedAt` stays put. Bumping it
          // made a device that had sat idle for days look like the newest copy
          // the moment it was opened, and sync then overwrote the real one.
          set(patch);
          track({
            type: 'streak_broken',
            previousStreak: state.streak,
            usedShield: patch.recoveryShields != null,
          });
        }
      },

      clearPending: () => set(NOTHING_PENDING),

      hydrateFromCloud: (snapshot) => set(completeSnapshot(snapshot)),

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

      reset: () => set({ ...freshSnapshot(), ...NOTHING_PENDING }),

      solveDailyPuzzle: (amount) => set((state) => {
        const today = todayStr();
        if (state.puzzleSolvedDate === today) return state; // already solved today
        const newXP = state.xp + amount;
        const newXpToday = getXpToday(state, today) + amount;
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
