import { CognitiveDomain, ExerciseType } from '../types';
import { getEngine } from '../utils/engines';

/**
 * Per-exercise-type level state. Lives here (and is re-exported from
 * progressStore) so the migration can reference it without pulling in the
 * full Zustand/AsyncStorage module graph — keeps the migrate function
 * unit-testable in node.
 */
export interface ExerciseLevelState {
  highestUnlocked: number;
  currentLevel: number;
}

// ─── Local helpers (mirrored in progressStore.ts) ────────────────────────────

const COGNITIVE_DOMAINS: CognitiveDomain[] = [
  'speed',
  'memory',
  'attention',
  'reasoning',
  'language',
];

interface DomainStatShape {
  score: number;
  sessions: number;
  bestAccuracy: number;
  lastPlayed: string | null;
  adaptiveDifficulty: string;
}

function emptyDomainStat(): DomainStatShape {
  return { score: 50, sessions: 0, bestAccuracy: 0, lastPlayed: null, adaptiveDifficulty: 'beginner' };
}

function initDomains(): Record<CognitiveDomain, DomainStatShape> {
  return COGNITIVE_DOMAINS.reduce((acc, d) => {
    acc[d] = emptyDomainStat();
    return acc;
  }, {} as Record<CognitiveDomain, DomainStatShape>);
}

function aggregateBrainScore(domains: Record<CognitiveDomain, DomainStatShape>): number {
  const active = COGNITIVE_DOMAINS
    .map((d) => domains[d])
    .filter((s) => s && s.sessions > 0);
  if (active.length === 0) return 50;
  return Math.round(active.reduce((sum, s) => sum + s.score, 0) / active.length);
}

// ─── Migration ───────────────────────────────────────────────────────────────

/**
 * Persisted-state migration. Pure and side-effect free.
 *
 *   v0 → v1: introduce per-domain stats. Legacy multiplication data folds into `speed`.
 *   v1 → v2: introduce per-exercise-type `exerciseLevels`, seeded from each
 *            exercise's domain adaptiveDifficulty (beginner→1, hard→4).
 */
export function migrateProgressStore(persisted: any, version: number): any {
  if (!persisted) return persisted;
  let current = persisted;
  let v = version;

  if (v === 0) {
    const domains = initDomains();
    domains.speed = {
      score: typeof current.brainScore === 'number' ? current.brainScore : 50,
      sessions: current.totalExercisesCompleted ?? 0,
      bestAccuracy: current.bestAccuracy ?? 0,
      lastPlayed: current.lastActiveDate ?? null,
      adaptiveDifficulty: current.adaptiveDifficulty ?? 'medium',
    };
    const sessionHistory = Array.isArray(current.sessionHistory)
      ? current.sessionHistory.map((r: any) => ({
          ...r,
          exerciseType: r.exerciseType ?? 'multiplication',
          domain: r.domain ?? 'speed',
        }))
      : [];
    const { adaptiveDifficulty, ...rest } = current;
    current = {
      ...rest,
      domains,
      sessionHistory,
      brainScore: aggregateBrainScore(domains),
    };
    v = 1;
  }

  if (v === 1) {
    const DIFF_TO_LEVEL: Record<string, number> = {
      beginner: 1, easy: 2, medium: 3, hard: 4,
    };
    const exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>> = {};
    const history: any[] = Array.isArray(current.sessionHistory) ? current.sessionHistory : [];
    const seen = Array.from(
      new Set(history.map((r) => r?.exerciseType).filter(Boolean)),
    ) as ExerciseType[];
    seen.forEach((type) => {
      try {
        const engine = getEngine(type);
        const adaptive = current.domains?.[engine.meta.domain]?.adaptiveDifficulty ?? 'beginner';
        const level = DIFF_TO_LEVEL[adaptive] ?? 1;
        exerciseLevels[type] = { highestUnlocked: level, currentLevel: level };
      } catch {
        // Unknown / unregistered engine — skip silently.
      }
    });
    current = { ...current, exerciseLevels };
    v = 2;
  }

  return current;
}
