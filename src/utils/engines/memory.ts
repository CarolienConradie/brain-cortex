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
 *   - `colorCoded: boolean` — render shapes in fixed per-shape colours as a
 *     redundant cue (see SHAPE_COLORS).
 * Without a vector, falls back to the legacy Difficulty-keyed defaults so
 * non-progression callers (workouts, mistake-replay) keep working.
 */

type SymbolPool = 'fruits' | 'shapes' | 'digits';
type RecallDir = 'forward' | 'backward';

const POOLS: Record<SymbolPool, string[]> = {
  fruits: ['🍎', '🍌', '🍇', '🍓', '🍊', '🥝', '🍉', '🫐', '🍒', '🥥', '🍍', '🥭'],
  // Geometric shapes are harder to subvocalise than named fruits — true
  // abstraction load, not just a re-skin.
  //
  // Every silhouette here is distinguishable at a glance. The old set paired
  // near-identical glyphs (◆/◇, ⬢/⬟, ▲/▽/◢, ●/◐) which made the exercise a
  // test of visual discrimination under time pressure rather than of working
  // memory — players lost sequences they had actually remembered correctly.
  // Kept to glyphs with near-universal font coverage (geometric block + card
  // suits + common dingbats) so nothing renders as tofu on Android.
  shapes: ['▲', '■', '●', '★', '✚', '◆', '⬢', '▬', '➤', '♥', '♠', '♣'],
  digits: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
};

/**
 * Fixed colour per shape, used only when a level opts in via
 * `custom.colorCoded`. Colour is a redundant cue: it never replaces the shape,
 * it just gives the visual system a second handle on each item so the load
 * lands on memory instead of on telling glyphs apart. Levels that are meant to
 * be hard (bosses, the L10+ tier) leave it off and stay monochrome.
 */
const SHAPE_COLORS: Record<string, string> = {
  '▲': '#E53E3E',
  '■': '#3182CE',
  '●': '#38A169',
  '★': '#D69E2E',
  '✚': '#805AD5',
  '◆': '#DD6B20',
  '⬢': '#0D9488',
  '▬': '#4A5568',
  '➤': '#2B6CB0',
  '♥': '#D53F8C',
  '♠': '#1A365D',
  '♣': '#276749',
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

/** Colour map for the tiles in play, or undefined when the level is monochrome. */
function colorsFor(tiles: string[], enabled: boolean): Record<string, string> | undefined {
  if (!enabled) return undefined;
  const map: Record<string, string> = {};
  for (const t of tiles) {
    const c = SHAPE_COLORS[t];
    if (c) map[t] = c;
  }
  return Object.keys(map).length > 0 ? map : undefined;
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
  colorCoded: boolean;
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
    colorCoded: vector?.custom?.colorCoded === true,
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
    payload: {
      sequence,
      recall: spec.recall,
      symbolColors: colorsFor(tiles, spec.colorCoded),
    },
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
