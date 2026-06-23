import { CognitiveDomain, Difficulty, ExerciseType } from '../types';
import { AssignedExercise, WorkoutCategory } from '../types/workout';
import { getAvailableEngines, ExerciseEngine } from './engines';
import { getProgression } from './engines/progressions';
import { levelToLegacyDifficulty } from './engines/levelSpec';
import type { DomainStat } from '../store/progressStore';
import type { ExerciseLevelState } from '../store/progressMigration';

const DURATION_BY_DIFFICULTY: Record<Difficulty, number> = { beginner: 1, easy: 2, medium: 3, hard: 4 };
const XP_BY_DIFFICULTY: Record<Difficulty, number> = { beginner: 20, easy: 30, medium: 50, hard: 80 };
const DIFF_ORDER: Difficulty[] = ['beginner', 'easy', 'medium', 'hard'];

// ─── Seeded LCG RNG ───────────────────────────────────────────────────────────

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s, 1664525) + 1013904223;
    s = s >>> 0;
    return s / 0x100000000;
  };
}

function dateToSeed(dateStr: string): number {
  return dateStr.split('').reduce((acc, c, i) => acc + c.charCodeAt(0) * (i + 1), 0);
}

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function stepDown(d: Difficulty): Difficulty {
  return DIFF_ORDER[Math.max(0, DIFF_ORDER.indexOf(d) - 1)];
}

// ─── Planner ──────────────────────────────────────────────────────────────────

export interface PlanParams {
  dateStr: string;
  count: number;
  domains: Record<CognitiveDomain, DomainStat>;
  baselineScores: Partial<Record<CognitiveDomain, number>>;
  recentDomains: CognitiveDomain[];   // played recently (e.g. yesterday) → deprioritised
  /**
   * Per-exercise-type level state. When an exercise has a registered
   * progression, the planner picks the player's current level for that
   * exercise and resolves difficulty from the level spec. Falls back to
   * the legacy per-domain adaptive difficulty when no progression / no
   * level state exists. Defaults to `{}` if omitted.
   */
  exerciseLevels?: Partial<Record<ExerciseType, ExerciseLevelState>>;
}

/**
 * Build a personalised daily workout:
 *  - weaker domains (lower score) are weighted more heavily
 *  - domains trained recently are deprioritised (rotation)
 *  - each exercise uses that domain's own adaptive difficulty
 *  - a gentle warm-up: the first exercise is one notch easier
 * Deterministic per day (seeded), so it's stable until regenerated.
 */
export function planWorkout(params: PlanParams): AssignedExercise[] {
  const { dateStr, count, domains, baselineScores, recentDomains } = params;
  const exerciseLevels = params.exerciseLevels ?? {};
  const rng = seededRng(dateToSeed(dateStr));

  // All engines, grouped by the domain they train (so we can mix games up).
  const enginesByDomain = new Map<CognitiveDomain, ExerciseEngine[]>();
  getAvailableEngines().forEach((e) => {
    const list = enginesByDomain.get(e.meta.domain) ?? [];
    list.push(e);
    enginesByDomain.set(e.meta.domain, list);
  });
  const coverable = [...enginesByDomain.keys()];
  if (coverable.length === 0) return [];

  // Weight each domain: weakness (lower score → higher) × recency penalty + jitter.
  const recent = new Set(recentDomains);
  const weight = new Map<CognitiveDomain, number>(
    coverable.map((d) => {
      const score = domains[d]?.score ?? baselineScores[d] ?? 50;
      const weakness = Math.max(0, Math.min(1, (100 - score) / 100));
      const recencyMult = recent.has(d) ? 0.5 : 1;
      const jitter = rng() * 0.08; // small daily variety
      return [d, (0.25 + weakness) * recencyMult + jitter];
    })
  );

  const sorted = [...coverable].sort((a, b) => (weight.get(b)! - weight.get(a)!)); // weakest first
  const counts = new Map<CognitiveDomain, number>(coverable.map((d) => [d, 0]));

  if (count <= coverable.length) {
    sorted.slice(0, count).forEach((d) => counts.set(d, 1));
  } else {
    coverable.forEach((d) => counts.set(d, 1));
    let remaining = count - coverable.length;
    const cap = Math.max(2, Math.ceil(count / 2));
    while (remaining > 0) {
      let best: CognitiveDomain | null = null;
      let bestVal = -Infinity;
      for (const d of sorted) {
        if ((counts.get(d) ?? 0) >= cap) continue;
        const val = weight.get(d)! / ((counts.get(d) ?? 0) + 1); // diminishing returns
        if (val > bestVal) { bestVal = val; best = d; }
      }
      if (!best) break;
      counts.set(best, (counts.get(best) ?? 0) + 1);
      remaining--;
    }
  }

  // Round-robin (weakest-first) so the same domain isn't clustered together.
  const ordered: CognitiveDomain[] = [];
  let placed = 0;
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  while (placed < total) {
    for (const d of sorted) {
      if ((counts.get(d) ?? 0) > 0) {
        ordered.push(d);
        counts.set(d, (counts.get(d) ?? 0) - 1);
        placed++;
      }
    }
  }

  return ordered.map((domain, i) => {
    // Pick one of the domain's games (seeded → varied but stable for the day).
    const engine = pick(enginesByDomain.get(domain)!, rng);
    const meta = engine.meta;
    const progression = getProgression(meta.type);

    // Level-driven path: when the exercise has a registered progression,
    // honour the player's current level instead of the domain's legacy
    // adaptive difficulty. Warm-up drops the first exercise by one level
    // (min 1). Difficulty is resolved through levelToLegacyDifficulty so
    // engines that haven't migrated to consume the vector still work.
    let diff: Difficulty;
    let level: number | undefined;
    if (progression) {
      const currentLevel = exerciseLevels[meta.type]?.currentLevel ?? 1;
      level = i === 0 ? Math.max(1, currentLevel - 1) : currentLevel;
      diff = levelToLegacyDifficulty(progression, level);
    } else {
      diff = domains[domain]?.adaptiveDifficulty ?? 'beginner';
      if (i === 0) diff = stepDown(diff);
    }

    return {
      id: `${dateStr}-${i}`,
      templateId: progression
        ? `${meta.type}-L${level}`
        : `${meta.type}-${diff}`,
      title: meta.title,
      description: meta.description,
      category: meta.category,
      exerciseType: meta.type,
      difficulty: diff,
      level,
      durationMinutes: DURATION_BY_DIFFICULTY[diff],
      xpReward: XP_BY_DIFFICULTY[diff],
      icon: meta.icon,
      completed: false,
    };
  });
}

export function getTodayDateStr(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getCategoryColor(category: WorkoutCategory): string {
  const map: Record<WorkoutCategory, string> = {
    arithmetic: '#0A84FF',
    memory:     '#FF6B6B',
    logic:      '#7C3AED',
    focus:      '#4ECDC4',
    learning:   '#34C759',
  };
  return map[category] ?? '#0A84FF';
}

