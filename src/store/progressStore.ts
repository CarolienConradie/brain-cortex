import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CognitiveDomain, Difficulty, ExerciseType, SessionResult } from '../types';
import { getAdaptiveDifficulty } from '../utils/difficultyEngine';
import { getEngine } from '../utils/engines';
import { getLevelFromXP } from '../constants/levels';
import type { AchievementId, UnlockedAchievement } from '../constants/achievements';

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
  unlockedAchievements: UnlockedAchievement[];
  baselineCompleted: boolean;
  baselineScores: Partial<Record<CognitiveDomain, number>>;  // starting-point snapshot
  bonusClaimedDate: string | null;  // YYYY-MM-DD the daily bonus was last claimed
  puzzleSolvedDate: string | null;  // YYYY-MM-DD the daily puzzle was solved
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
  baselineCompleted: boolean;
  baselineScores: Partial<Record<CognitiveDomain, number>>;
  bonusClaimedDate: string | null;
  puzzleSolvedDate: string | null;
  updatedAt: number;

  // Transient — cleared after ResultsScreen reads them
  pendingLevelUps: number;
  pendingAchievements: AchievementId[];
  pendingDifficultyChange: { from: Difficulty; to: Difficulty } | null;

  recordExercise: (result: SessionResult) => void;
  checkAndUpdateStreak: () => void;
  clearPending: () => void;
  hydrateFromCloud: (snapshot: ProgressSnapshot) => void;
  applyBaseline: (scores: Partial<Record<CognitiveDomain, number>>) => void;
  claimDailyBonus: (amount: number) => void;
  solveDailyPuzzle: (amount: number) => void;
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
    baselineCompleted: false,
    baselineScores: {} as Partial<Record<CognitiveDomain, number>>,
    bonusClaimedDate: null as string | null,
    puzzleSolvedDate: null as string | null,
    updatedAt: 0,
    pendingLevelUps: 0,
    pendingAchievements: [] as AchievementId[],
    pendingDifficultyChange: null as { from: Difficulty; to: Difficulty } | null,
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
    unlockedAchievements: s.unlockedAchievements,
    baselineCompleted: s.baselineCompleted,
    baselineScores: s.baselineScores,
    bonusClaimedDate: s.bonusClaimedDate,
    puzzleSolvedDate: s.puzzleSolvedDate,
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
          updatedAt: Date.now(),
          unlockedAchievements: [
            ...state.unlockedAchievements,
            ...newlyUnlocked.map((id) => ({ id, unlockedAt: new Date().toISOString() })),
          ],
          pendingLevelUps: levelUps,
          pendingAchievements: newlyUnlocked,
          pendingDifficultyChange: newDifficultyChange,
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

      clearPending: () => set({ pendingLevelUps: 0, pendingAchievements: [], pendingDifficultyChange: null }),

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
        unlockedAchievements: snapshot.unlockedAchievements ?? [],
        baselineCompleted: snapshot.baselineCompleted ?? false,
        baselineScores: snapshot.baselineScores ?? {},
        bonusClaimedDate: snapshot.bonusClaimedDate ?? null,
        puzzleSolvedDate: snapshot.puzzleSolvedDate ?? null,
        updatedAt: snapshot.updatedAt ?? Date.now(),
      }),

      claimDailyBonus: (amount) => set((state) => {
        const today = todayStr();
        if (state.bonusClaimedDate === today) return state; // already claimed today
        const newXP = state.xp + amount;
        const newXpToday = state.xpEarnedTodayDate === today ? state.xpEarnedToday + amount : amount;
        return {
          xp: newXP,
          level: getLevelFromXP(newXP),
          xpEarnedToday: newXpToday,
          xpEarnedTodayDate: today,
          bonusClaimedDate: today,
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
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      migrate: (persisted: any, version: number) => {
        if (!persisted) return persisted;
        // v0 → v1: introduce per-domain stats. All prior sessions were
        // multiplication (the speed domain), so fold legacy data into `speed`.
        if (version === 0) {
          const domains = initDomains();
          domains.speed = {
            score: typeof persisted.brainScore === 'number' ? persisted.brainScore : 50,
            sessions: persisted.totalExercisesCompleted ?? 0,
            bestAccuracy: persisted.bestAccuracy ?? 0,
            lastPlayed: persisted.lastActiveDate ?? null,
            adaptiveDifficulty: persisted.adaptiveDifficulty ?? 'medium',
          };
          const sessionHistory = Array.isArray(persisted.sessionHistory)
            ? persisted.sessionHistory.map((r: any) => ({
                ...r,
                exerciseType: r.exerciseType ?? 'multiplication',
                domain: r.domain ?? 'speed',
              }))
            : [];
          const { adaptiveDifficulty, ...rest } = persisted;
          return {
            ...rest,
            domains,
            sessionHistory,
            brainScore: aggregateBrainScore(domains),
          };
        }
        return persisted;
      },
      partialize: (s) => getProgressSnapshot(s),
    }
  )
);
