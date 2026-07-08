import { CognitiveDomain, ExerciseType, SessionResult } from '../types';
import {
  getProgressSnapshot,
  useProgressStore,
  ExerciseLevelState,
  ProgressSnapshot,
} from '../store/progressStore';

/**
 * Demo data factory.
 *
 * Builds a realistic progress snapshot that showcases the level system:
 *   - User is at app level 3 with a 5-day streak.
 *   - Multiplication: cleared L1–L3, currently grinding L4 Master (partway
 *     to L5 unlock — accuracy bar met, streak bar not).
 *   - Memory-sequence: cleared L1–L2, sitting on L3 Investigator.
 *   - Addition: cleared L1, sitting on L2.
 *   - Pattern: cleared nothing yet, sitting on L1.
 *   - Every other registered engine: untouched (L1, locked-feeling but
 *     tappable so the demo can also show a fresh ladder).
 *
 * Imported by authStore.loginAsDemo and (in future) by any reset-demo
 * developer tooling. Pure-data — no React, no side effects until invoked.
 */

function todayMinusDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isoMinusDays(n: number, hour = 19): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

interface DemoSessionInput {
  daysAgo: number;
  exerciseType: ExerciseType;
  domain: CognitiveDomain;
  level: number;
  difficulty: string;
  accuracy: number;
  avgResponseTimeMs: number;
  totalScore: number;
  xpEarned: number;
  isBossRound?: boolean;
  hintsUsed?: number;
}

function session(input: DemoSessionInput) {
  return {
    date: todayMinusDays(input.daysAgo),
    exerciseType: input.exerciseType,
    domain: input.domain,
    accuracy: input.accuracy,
    avgResponseTimeMs: input.avgResponseTimeMs,
    totalScore: input.totalScore,
    xpEarned: input.xpEarned,
    difficulty: input.difficulty,
    completedAt: isoMinusDays(input.daysAgo),
    level: input.level,
    hintsUsed: input.hintsUsed ?? 0,
    isBossRound: input.isBossRound ?? false,
  };
}

/**
 * The seeded snapshot. Deterministic so screenshots and demos look the same
 * every time you click "Continue as demo".
 */
export function buildDemoSnapshot(): ProgressSnapshot {
  const sessionHistory = [
    // ── Multiplication: through L3, grinding L4 ────────────────────────────
    session({
      daysAgo: 6, exerciseType: 'multiplication', domain: 'speed',
      level: 1, difficulty: 'beginner', accuracy: 0.9, avgResponseTimeMs: 3200,
      totalScore: 1080, xpEarned: 165,
    }),
    session({
      daysAgo: 5, exerciseType: 'multiplication', domain: 'speed',
      level: 2, difficulty: 'easy', accuracy: 0.95, avgResponseTimeMs: 3500,
      totalScore: 1240, xpEarned: 192,
    }),
    session({
      daysAgo: 4, exerciseType: 'multiplication', domain: 'speed',
      level: 3, difficulty: 'medium', accuracy: 0.9, avgResponseTimeMs: 4100,
      totalScore: 1390, xpEarned: 244,
    }),
    session({
      daysAgo: 3, exerciseType: 'multiplication', domain: 'speed',
      level: 3, difficulty: 'medium', accuracy: 0.95, avgResponseTimeMs: 3800,
      totalScore: 1450, xpEarned: 258,
    }),
    session({
      daysAgo: 2, exerciseType: 'multiplication', domain: 'speed',
      level: 4, difficulty: 'hard', accuracy: 0.85, avgResponseTimeMs: 5200,
      totalScore: 1310, xpEarned: 295,
    }),
    session({
      daysAgo: 1, exerciseType: 'multiplication', domain: 'speed',
      level: 4, difficulty: 'hard', accuracy: 0.9, avgResponseTimeMs: 4800,
      totalScore: 1420, xpEarned: 312,
    }),
    // ── Memory: through L2, sitting on L3 ──────────────────────────────────
    session({
      daysAgo: 5, exerciseType: 'memory-sequence', domain: 'memory',
      level: 1, difficulty: 'beginner', accuracy: 0.9, avgResponseTimeMs: 8500,
      totalScore: 1050, xpEarned: 158,
    }),
    session({
      daysAgo: 4, exerciseType: 'memory-sequence', domain: 'memory',
      level: 2, difficulty: 'easy', accuracy: 0.9, avgResponseTimeMs: 9100,
      totalScore: 1180, xpEarned: 192,
    }),
    session({
      daysAgo: 2, exerciseType: 'memory-sequence', domain: 'memory',
      level: 3, difficulty: 'medium', accuracy: 0.8, avgResponseTimeMs: 10_400,
      totalScore: 1090, xpEarned: 214,
    }),
    // ── Addition: through L1, sitting on L2 ───────────────────────────────
    session({
      daysAgo: 6, exerciseType: 'addition', domain: 'speed',
      level: 1, difficulty: 'beginner', accuracy: 0.95, avgResponseTimeMs: 2400,
      totalScore: 1100, xpEarned: 178,
    }),
    session({
      daysAgo: 3, exerciseType: 'addition', domain: 'speed',
      level: 2, difficulty: 'easy', accuracy: 0.85, avgResponseTimeMs: 3100,
      totalScore: 1040, xpEarned: 169,
    }),
    // ── Pattern: still on L1 ──────────────────────────────────────────────
    session({
      daysAgo: 1, exerciseType: 'pattern', domain: 'reasoning',
      level: 1, difficulty: 'beginner', accuracy: 0.7, avgResponseTimeMs: 6100,
      totalScore: 880, xpEarned: 122,
    }),
  ];

  const exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
    multiplication:    { highestUnlocked: 4, currentLevel: 4 },
    'memory-sequence': { highestUnlocked: 3, currentLevel: 3 },
    addition:          { highestUnlocked: 2, currentLevel: 2 },
    pattern:           { highestUnlocked: 1, currentLevel: 1 },
  };

  // Per-domain stats roughly reflect the play above.
  const domains = {
    speed:     { score: 78, sessions: 8, bestAccuracy: 0.95, lastPlayed: todayMinusDays(1), adaptiveDifficulty: 'hard' as const },
    memory:    { score: 70, sessions: 3, bestAccuracy: 0.9,  lastPlayed: todayMinusDays(2), adaptiveDifficulty: 'medium' as const },
    attention: { score: 50, sessions: 0, bestAccuracy: 0,    lastPlayed: null, adaptiveDifficulty: 'beginner' as const },
    reasoning: { score: 55, sessions: 1, bestAccuracy: 0.7,  lastPlayed: todayMinusDays(1), adaptiveDifficulty: 'beginner' as const },
    language:  { score: 50, sessions: 0, bestAccuracy: 0,    lastPlayed: null, adaptiveDifficulty: 'beginner' as const },
  };

  const xp = sessionHistory.reduce((sum, s) => sum + s.xpEarned, 0);

  return {
    xp,
    level: 3,
    brainScore: 68,
    streak: 6,
    recoveryShields: 0,
    lastActiveDate: todayMinusDays(1),
    totalExercisesCompleted: sessionHistory.length,
    bestAccuracy: 0.95,
    fastestAvgResponseTimeMs: 2400,
    xpEarnedToday: 0,
    xpEarnedTodayDate: null,
    sessionHistory,
    domains,
    exerciseLevels,
    unlockedAchievements: [
      { id: 'first_workout', unlockedAt: isoMinusDays(6) },
      { id: 'streak_3',      unlockedAt: isoMinusDays(3) },
      { id: 'accuracy_90',   unlockedAt: isoMinusDays(5) },
    ],
    baselineCompleted: true,
    baselineScores: { speed: 60, memory: 55, attention: 50, reasoning: 50, language: 50 },
    puzzleSolvedDate: null,
    lastBenchmarkDate: null,
    lastMarathonDate: null,
    marathonStreak: 0,
    bestPerLevel: {},
    researchConsent: false,
    updatedAt: Date.now(),
  };
}

/** Hydrate the live progress store from the demo snapshot. */
export function applyDemoSnapshot(): void {
  useProgressStore.getState().hydrateFromCloud(buildDemoSnapshot());
}

// Re-export the snapshot type for callers that want to inspect what they got.
export type { ProgressSnapshot };

// Silence unused-import lint if getProgressSnapshot is ever removed above —
// retained so future tooling (e.g. a "save current state as demo" button) can
// round-trip through this module without an extra import.
void getProgressSnapshot;
