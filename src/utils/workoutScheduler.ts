import { Difficulty } from '../types';
import { WorkoutExerciseTemplate, AssignedExercise, WorkoutCategory } from '../types/workout';

// ─── Exercise catalog ─────────────────────────────────────────────────────────
// Only arithmetic is playable now; others are scaffolded for future categories.

const CATALOG: WorkoutExerciseTemplate[] = [
  // Arithmetic — easy
  {
    id: 'arith-easy-1',
    title: 'Quick Multiply',
    description: 'Solve 10 multiplication problems as fast as you can.',
    category: 'arithmetic',
    exerciseType: 'multiplication',
    difficulty: 'easy',
    durationMinutes: 2,
    xpReward: 30,
    icon: '✖️',
  },
  {
    id: 'arith-easy-2',
    title: 'Times Tables Warmup',
    description: 'Light multiplication drill to warm up your brain.',
    category: 'arithmetic',
    exerciseType: 'multiplication',
    difficulty: 'easy',
    durationMinutes: 2,
    xpReward: 30,
    icon: '🔢',
  },
  // Arithmetic — medium
  {
    id: 'arith-med-1',
    title: 'Speed Multiplier',
    description: 'Race against the clock on harder multiplication sets.',
    category: 'arithmetic',
    exerciseType: 'multiplication',
    difficulty: 'medium',
    durationMinutes: 3,
    xpReward: 50,
    icon: '⚡',
  },
  {
    id: 'arith-med-2',
    title: 'Number Crunch',
    description: 'Beat your previous time on medium multiplication.',
    category: 'arithmetic',
    exerciseType: 'multiplication',
    difficulty: 'medium',
    durationMinutes: 3,
    xpReward: 50,
    icon: '🧮',
  },
  {
    id: 'arith-med-3',
    title: 'Times Tables Challenge',
    description: 'Test your multiplication speed at medium difficulty.',
    category: 'arithmetic',
    exerciseType: 'multiplication',
    difficulty: 'medium',
    durationMinutes: 3,
    xpReward: 55,
    icon: '🔥',
  },
  // Arithmetic — hard
  {
    id: 'arith-hard-1',
    title: 'Elite Multiplier',
    description: 'The toughest multiplication drill — are you ready?',
    category: 'arithmetic',
    exerciseType: 'multiplication',
    difficulty: 'hard',
    durationMinutes: 4,
    xpReward: 80,
    icon: '💎',
  },
  {
    id: 'arith-hard-2',
    title: 'Math Sprint',
    description: 'Hard multiplication under pressure. Push your limits.',
    category: 'arithmetic',
    exerciseType: 'multiplication',
    difficulty: 'hard',
    durationMinutes: 4,
    xpReward: 80,
    icon: '🏆',
  },
];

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

// ─── Generator ───────────────────────────────────────────────────────────────

export function generateWorkoutForDate(dateStr: string, adaptiveDifficulty: Difficulty = 'medium'): AssignedExercise[] {
  const rng = seededRng(dateToSeed(dateStr));

  // Pick a difficulty plan biased toward the adaptive difficulty
  const plans = PLANS_BY_DIFFICULTY[adaptiveDifficulty];
  const plan = pick(plans, rng);

  const exercises: AssignedExercise[] = [];
  const usedTemplateIds = new Set<string>();

  for (let i = 0; i < plan.length; i++) {
    const diff = plan[i];
    const pool = CATALOG.filter(
      (t) => t.difficulty === diff && !usedTemplateIds.has(t.id)
    );

    // Fallback: if we exhausted the pool, allow reuse
    const candidates = pool.length > 0 ? pool : CATALOG.filter((t) => t.difficulty === diff);
    const template = pick(candidates, rng);
    usedTemplateIds.add(template.id);

    exercises.push({
      id: `${dateStr}-${i}`,
      templateId: template.id,
      title: template.title,
      description: template.description,
      category: template.category,
      exerciseType: template.exerciseType,
      difficulty: template.difficulty,
      durationMinutes: template.durationMinutes,
      xpReward: template.xpReward,
      icon: template.icon,
      completed: false,
    });
  }

  return exercises;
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
    arithmetic: '#6C63FF',
    memory:     '#FF6B6B',
    logic:      '#4ECDC4',
    focus:      '#FFE66D',
    learning:   '#A8E6CF',
  };
  return map[category] ?? '#6C63FF';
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
