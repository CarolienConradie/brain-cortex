import { Difficulty } from '../types';
import { AssignedExercise, WorkoutCategory } from '../types/workout';
import { getAvailableEngines } from './engines';

// Difficulty pools keyed by adaptive difficulty — biased toward the recommended level
const PLANS_BY_DIFFICULTY: Record<Difficulty, Difficulty[][]> = {
  easy: [
    ['easy', 'easy', 'medium'],
    ['easy', 'easy', 'easy'],
    ['easy', 'easy', 'medium'],
    ['easy', 'easy', 'easy', 'medium'],
    ['easy', 'easy', 'easy', 'easy', 'medium'],
  ],
  medium: [
    ['easy', 'medium', 'medium'],
    ['easy', 'medium', 'hard'],
    ['medium', 'medium', 'hard'],
    ['easy', 'medium', 'medium', 'hard'],
    ['easy', 'easy', 'medium', 'hard'],
    ['medium', 'medium', 'medium', 'hard'],
    ['easy', 'medium', 'medium', 'medium', 'hard'],
  ],
  hard: [
    ['medium', 'hard', 'hard'],
    ['hard', 'hard', 'hard'],
    ['medium', 'medium', 'hard', 'hard'],
    ['medium', 'hard', 'hard', 'hard'],
    ['hard', 'hard', 'hard', 'hard'],
  ],
};

const DURATION_BY_DIFFICULTY: Record<Difficulty, number> = { easy: 2, medium: 3, hard: 4 };
const XP_BY_DIFFICULTY: Record<Difficulty, number> = { easy: 30, medium: 50, hard: 80 };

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

function shuffleSeeded<T>(arr: T[], rng: () => number): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// ─── Generator ───────────────────────────────────────────────────────────────

/**
 * Build today's workout: a difficulty plan (biased toward the adaptive level)
 * with exercise types rotated across the available engines for domain variety.
 */
export function generateWorkoutForDate(
  dateStr: string,
  adaptiveDifficulty: Difficulty = 'medium'
): AssignedExercise[] {
  const rng = seededRng(dateToSeed(dateStr));

  const plan = pick(PLANS_BY_DIFFICULTY[adaptiveDifficulty], rng);
  const engines = getAvailableEngines();
  // Shuffle engine order per-day so the rotation varies, keeping variety across slots.
  const order = shuffleSeeded(engines, rng);

  return plan.map((diff, i) => {
    const engine = order[i % order.length];
    const meta = engine.meta;
    return {
      id: `${dateStr}-${i}`,
      templateId: `${meta.type}-${diff}`,
      title: meta.title,
      description: meta.description,
      category: meta.category,
      exerciseType: meta.type,
      difficulty: diff,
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

export function getCategoryIcon(category: WorkoutCategory): string {
  const map: Record<WorkoutCategory, string> = {
    arithmetic: '🔢',
    memory:     '🧠',
    logic:      '🧩',
    focus:      '🎯',
    learning:   '📚',
  };
  return map[category] ?? '⚡';
}
