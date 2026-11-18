import { CognitiveDomain, ExerciseType, SessionResult } from '../types';
import {
  getProgressSnapshot,
  useProgressStore,
  ExerciseLevelState,
  ProgressSnapshot,
} from '../store/progressStore';
import { useFactMasteryStore } from '../store/factMasteryStore';
import { useCalibrationStore, LevelCalibration } from '../store/calibrationStore';
import { useMistakeStore, MistakeEntry } from '../store/mistakeStore';
import { useWorkoutStore } from '../store/workoutStore';
import { useEventLogStore } from '../store/eventLogStore';
import { FactStats, allFacts, parseFactKey } from './factMastery';

/**
 * Demo data factory.
 *
 * Builds a realistic progress snapshot that showcases the level system:
 *   - User is at app level 3 with a 5-day streak.
 *   - Times Tables: cleared L1–L3, currently grinding L4 (partway to the L5
 *     unlock — accuracy bar met, streak bar not).
 *   - Memory-sequence: cleared L1–L2, sitting on L3 Investigator.
 *   - Wide Vision: cleared L1, sitting on L2.
 *   - Pattern: cleared nothing yet, sitting on L1.
 *   - Every other registered engine: untouched (L1, locked-feeling but
 *     tappable so the demo can also show a fresh ladder).
 *
 * Imported by authStore: `loginAsDemo` for the app's "Continue as demo"
 * button, and `startDemoProfile` for the public demo build. No React, and no
 * side effects until a function is called.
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
  totalDurationMs?: number;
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
    // A real duration, so the weekly minutes come from data rather than the
    // 90-second fallback meant for records written before it was stored.
    totalDurationMs: input.totalDurationMs ?? 165_000,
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
    // ── Last week ──────────────────────────────────────────────────────────
    // A quieter, less accurate week, so "Week in review" has a real baseline
    // to compare against rather than falling back to "first week". The step up
    // in Speed accuracy is what makes "most improved" show something.
    session({
      daysAgo: 12, exerciseType: 'times-tables', domain: 'speed',
      level: 1, difficulty: 'beginner', accuracy: 0.7, avgResponseTimeMs: 4600,
      totalScore: 760, xpEarned: 92,
    }),
    session({
      daysAgo: 10, exerciseType: 'times-tables', domain: 'speed',
      level: 1, difficulty: 'beginner', accuracy: 0.75, avgResponseTimeMs: 4400,
      totalScore: 820, xpEarned: 104,
    }),
    session({
      daysAgo: 9, exerciseType: 'memory-sequence', domain: 'memory',
      level: 1, difficulty: 'beginner', accuracy: 0.8, avgResponseTimeMs: 9800,
      totalScore: 890, xpEarned: 118,
    }),
    session({
      daysAgo: 8, exerciseType: 'pattern', domain: 'reasoning',
      level: 1, difficulty: 'beginner', accuracy: 0.65, avgResponseTimeMs: 7200,
      totalScore: 640, xpEarned: 86,
    }),

    // ── Multiplication: through L3, grinding L4 ────────────────────────────
    session({
      daysAgo: 6, exerciseType: 'times-tables', domain: 'speed',
      level: 1, difficulty: 'beginner', accuracy: 0.9, avgResponseTimeMs: 3200,
      totalScore: 1080, xpEarned: 165,
    }),
    session({
      daysAgo: 5, exerciseType: 'times-tables', domain: 'speed',
      level: 2, difficulty: 'easy', accuracy: 0.95, avgResponseTimeMs: 3500,
      totalScore: 1240, xpEarned: 192,
    }),
    session({
      daysAgo: 4, exerciseType: 'times-tables', domain: 'speed',
      level: 3, difficulty: 'medium', accuracy: 0.9, avgResponseTimeMs: 4100,
      totalScore: 1390, xpEarned: 244,
    }),
    session({
      daysAgo: 3, exerciseType: 'times-tables', domain: 'speed',
      level: 3, difficulty: 'medium', accuracy: 0.95, avgResponseTimeMs: 3800,
      totalScore: 1450, xpEarned: 258,
    }),
    session({
      daysAgo: 2, exerciseType: 'times-tables', domain: 'speed',
      level: 4, difficulty: 'hard', accuracy: 0.85, avgResponseTimeMs: 5200,
      totalScore: 1310, xpEarned: 295,
    }),
    session({
      daysAgo: 1, exerciseType: 'times-tables', domain: 'speed',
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
      daysAgo: 6, exerciseType: 'ufov', domain: 'attention',
      level: 1, difficulty: 'beginner', accuracy: 0.95, avgResponseTimeMs: 2400,
      totalScore: 1100, xpEarned: 178,
    }),
    session({
      daysAgo: 3, exerciseType: 'ufov', domain: 'attention',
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
    'times-tables':    { highestUnlocked: 4, currentLevel: 4 },
    'memory-sequence': { highestUnlocked: 3, currentLevel: 3 },
    ufov:              { highestUnlocked: 2, currentLevel: 2 },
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
    // One banked shield, and yesterday as the last active day — so the demo
    // lands on the state where a rest day is actually available, rather than
    // showing the feature greyed out.
    recoveryShields: 1,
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

/**
 * Per-fact demo record for the 12 x 12 grid.
 *
 * Shaped to look like someone genuinely partway through: the small tables and
 * the anchors are cold, the middle of the grid is coming along, and the
 * classic hard corner is still shaky. Deterministic, so the demo looks the
 * same every time.
 */
export function buildDemoFactStats(): FactStats {
  const stats: FactStats = {};
  const seen = isoMinusDays(1);

  allFacts().forEach((key) => {
    const { a, b } = parseFactKey(key);
    const anchored = [1, 2, 5, 10].includes(a) || [1, 2, 5, 10].includes(b);
    const hard = a >= 6 && b >= 6;

    if (hard && (a + b) % 3 === 0) {
      // Still losing these.
      stats[key] = { attempts: 5, correct: 2, streak: 0, lastSeen: seen, lastMs: 6_200, bestMs: 4_100 };
    } else if (anchored) {
      // Known cold — fast enough to count as recall.
      stats[key] = { attempts: 6, correct: 6, streak: 4, lastSeen: seen, lastMs: 1_100, bestMs: 900 };
    } else if (!hard) {
      // Right but still visibly working it out.
      stats[key] = { attempts: 4, correct: 4, streak: 3, lastSeen: seen, lastMs: 4_400, bestMs: 3_900 };
    }
    // The hard corner that isn't shaky is simply left unseen.
  });

  return stats;
}

/** Where the staircase has settled for the exercises the demo has played. */
export function buildDemoCalibration(): Record<string, LevelCalibration> {
  return {
    // Comfortably on top of this level — the ladder should read "ready to move up".
    'times-tables:4': { intensity: 0.86, trials: 72, sessions: 6 },
    'memory-sequence:3': { intensity: 0.48, trials: 44, sessions: 4 },
    // Barely started, so the UI should say it's still calibrating.
    'ufov:2': { intensity: 0.18, trials: 8, sessions: 1 },
  };
}

/** A couple of missed questions, so the review surfaces aren't empty. */
export function buildDemoMistakes(): MistakeEntry[] {
  return [
    {
      exerciseType: 'times-tables',
      difficulty: 'medium',
      prompt: '7 × 8',
      displayText: '7 × 8',
      correctAnswer: '56',
      userAnswer: '54',
      consecutiveCorrect: 1,
      lastSeen: isoMinusDays(2),
    },
    {
      exerciseType: 'analogies',
      difficulty: 'medium',
      prompt: 'ember → fire',
      displayText: 'ember is to fire as drop is to …',
      correctAnswer: 'ocean',
      userAnswer: 'rain',
      consecutiveCorrect: 0,
      lastSeen: isoMinusDays(1),
    },
  ];
}

/**
 * Hydrate the live stores from the demo snapshot.
 *
 * Covers the sibling stores too. The demo used to seed progress alone, which
 * meant every surface built on fact mastery, calibration or mistakes showed up
 * empty — the demo was quietly advertising a smaller app than the real one.
 */
export function applyDemoSnapshot(): void {
  useProgressStore.getState().hydrateFromCloud(buildDemoSnapshot());
  useFactMasteryStore.getState().hydrateFromCloud(buildDemoFactStats());
  useCalibrationStore.getState().hydrateFromCloud(buildDemoCalibration());
  useMistakeStore.getState().hydrateFromCloud(buildDemoMistakes());
}

/** Anything persisted with zustand's `persist` middleware. */
interface PersistedStore {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (fn: () => void) => () => void;
  };
}

/** Resolves once a persisted store has read back what this browser last saved. */
function whenHydrated(store: PersistedStore): Promise<void> {
  return new Promise((resolve) => {
    if (store.persist.hasHydrated()) return resolve();
    const off = store.persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}

/**
 * How long the demo build waits for persisted stores before seeding anyway.
 * Storage that never answers (blocked site data, a private window) must not
 * leave a visitor staring at the loading screen.
 */
const HYDRATION_TIMEOUT_MS = 2000;

/**
 * Open the public demo build on the seeded profile, the same every visit.
 *
 * The persisted stores read back from AsyncStorage asynchronously. Seeding
 * before that finishes would let a previous visit's leftovers land on top of
 * the seed a moment later, so this waits for them, then clears every
 * user-scoped store and seeds. Clearing matters because fact mastery and
 * calibration merge on hydrate rather than overwrite.
 *
 * Also what "Reset demo" on the Profile screen calls.
 */
export async function startDemoProfile(): Promise<void> {
  const stores: PersistedStore[] = [
    useProgressStore,
    useFactMasteryStore,
    useCalibrationStore,
    useMistakeStore,
    useWorkoutStore,
    useEventLogStore,
  ];
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(stores.map(whenHydrated)),
    new Promise((resolve) => {
      timer = setTimeout(resolve, HYDRATION_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);

  useProgressStore.getState().reset();
  useFactMasteryStore.getState().clearAll();
  useCalibrationStore.getState().clearAll();
  useMistakeStore.getState().clearAll();
  useWorkoutStore.getState().reset();
  useEventLogStore.getState().reset();
  applyDemoSnapshot();
}

// Re-export the snapshot type for callers that want to inspect what they got.
export type { ProgressSnapshot };

// Silence unused-import lint if getProgressSnapshot is ever removed above —
// retained so future tooling (e.g. a "save current state as demo" button) can
// round-trip through this module without an extra import.
void getProgressSnapshot;
