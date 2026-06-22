import { Difficulty, ExerciseQuestion } from '../../types';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

/**
 * Memory Sequence — trains working memory. Study a sequence of symbols, then
 * tap them back in order (or in reverse, at higher levels).
 *
 * Vector-aware: when a DifficultyVector is provided the engine reads
 * sequence length, distractor count, study/recall times, and two
 * memory-specific knobs from `vector.custom`:
 *   - `recall: 'forward' | 'backward'` — order the user must tap.
 *   - `pool:   'fruits' | 'shapes' | 'digits'` — symbol set (abstraction).
 * Without a vector, falls back to the legacy Difficulty-keyed defaults so
 * non-progression callers (workouts, mistake-replay) keep working.
 */

type SymbolPool = 'fruits' | 'shapes' | 'digits';
type RecallDir = 'forward' | 'backward';

const POOLS: Record<SymbolPool, string[]> = {
  fruits: ['🍎', '🍌', '🍇', '🍓', '🍊', '🥝', '🍉', '🫐', '🍒', '🥥', '🍍', '🥭'],
  // Geometric shapes are harder to subvocalise than named fruits — true
  // abstraction load, not just a re-skin.
  shapes: ['▲', '■', '●', '◆', '★', '✚', '◢', '◐', '▽', '⬢', '◇', '⬟'],
  digits: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
};

const LENGTH: Record<Difficulty, number> = { beginner: 2, easy: 3, medium: 4, hard: 5 };
const DISTRACTORS: Record<Difficulty, number> = { beginner: 0, easy: 0, medium: 1, hard: 2 };
const TIME_LIMITS: Record<Difficulty, number> = { beginner: 15_000, easy: 16_000, medium: 18_000, hard: 20_000 };
const STUDY_MS: Record<Difficulty, number> = { beginner: 3_500, easy: 4_000, medium: 5_000, hard: 6_500 };

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function sample<T>(arr: T[], n: number): T[] {
  return shuffle(arr).slice(0, n);
}

function isPool(p: unknown): p is SymbolPool {
  return p === 'fruits' || p === 'shapes' || p === 'digits';
}

function isRecall(r: unknown): r is RecallDir {
  return r === 'forward' || r === 'backward';
}

function resolveSpec(
  difficulty: Difficulty,
  vector: DifficultyVector | undefined,
): {
  length: number;
  distractorCount: number;
  studyMs: number;
  parTimeMs: number;
  pool: SymbolPool;
  recall: RecallDir;
} {
  const customPool = vector?.custom?.pool;
  const customRecall = vector?.custom?.recall;
  return {
    length: vector?.itemCount ?? LENGTH[difficulty],
    distractorCount: vector?.distractorCount ?? DISTRACTORS[difficulty],
    studyMs: vector?.studyMs ?? STUDY_MS[difficulty],
    parTimeMs: vector?.parTimeMs ?? TIME_LIMITS[difficulty],
    pool: isPool(customPool) ? customPool : 'fruits',
    recall: isRecall(customRecall) ? customRecall : 'forward',
  };
}

function makeMemoryQuestion(
  difficulty: Difficulty,
  vector: DifficultyVector | undefined,
): ExerciseQuestion {
  const spec = resolveSpec(difficulty, vector);
  const pool = POOLS[spec.pool];
  // Cap length at pool size so we can always pick distinct symbols.
  const safeLength = Math.min(spec.length, pool.length);
  const sequence = sample(pool, safeLength);
  const remaining = pool.filter((s) => !sequence.includes(s));
  const distractors = sample(remaining, Math.min(spec.distractorCount, remaining.length));
  const tiles = shuffle([...sequence, ...distractors]);
  return {
    id: `memory_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    displayText:
      spec.recall === 'backward' ? 'Recall the sequence in REVERSE order' : 'Recall the sequence in order',
    prompt: spec.recall === 'backward' ? 'Tap the symbols in REVERSE order' : 'Recall the sequence',
    choices: tiles,
    payload: { sequence, recall: spec.recall },
  };
}

function expectedAnswer(question: ExerciseQuestion): string {
  const sequence = (question.payload?.sequence as string[]) ?? [];
  const recall = (question.payload?.recall as RecallDir | undefined) ?? 'forward';
  const ordered = recall === 'backward' ? [...sequence].reverse() : sequence;
  return ordered.join(',');
}

export const memoryEngine: ExerciseEngine = {
  meta: {
    type: 'memory-sequence',
    title: 'Memory Recall',
    description: 'Memorize a sequence of symbols, then tap them back in order.',
    icon: '🧠',
    domain: 'memory',
    category: 'memory',
    interaction: 'sequence-recall',
  },

  generate(difficulty, count, vector) {
    return Array.from({ length: count }, () => makeMemoryQuestion(difficulty, vector));
  },

  generateOne(difficulty, vector) {
    return makeMemoryQuestion(difficulty, vector);
  },

  parTimeMs(difficulty, vector) {
    return vector?.parTimeMs ?? TIME_LIMITS[difficulty];
  },

  studyDurationMs(difficulty, vector) {
    return vector?.studyMs ?? STUDY_MS[difficulty];
  },

  isCorrect(question, rawAnswer) {
    return rawAnswer === expectedAnswer(question);
  },

  correctAnswerLabel(question) {
    return expectedAnswer(question).split(',').join(' ');
  },

  formatUserAnswer(rawAnswer) {
    return rawAnswer.split(',').join(' ');
  },
};
