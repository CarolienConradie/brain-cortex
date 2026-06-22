import { Difficulty, ExerciseQuestion } from '../../types';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

/**
 * Stroop — attention / inhibition. The classic colour-vs-word interference task.
 *
 * Vector-aware. Three memory-specific knobs live under `vector.custom`:
 *   - `colorCount`     — pool size (4..6) — more colours = harder pick + more distractors.
 *   - `congruentRatio` — 0..1 — fraction of questions where word matches ink.
 *   - `mode`           — 'color' | 'word' | 'mixed'
 *       color: name the INK (classic Stroop, default)
 *       word:  name the WORD (anti-Stroop — fights the same instinct in the opposite direction)
 *       mixed: prompt switches per question (highest cognitive flexibility load)
 *
 * Without a vector, falls back to legacy Difficulty-keyed defaults so non-level
 * callers (workouts, mistake-replay) keep working.
 */

const ALL_COLORS = ['RED', 'BLUE', 'GREEN', 'YELLOW', 'PURPLE', 'ORANGE'] as const;
type ColorWord = (typeof ALL_COLORS)[number];

type Mode = 'color' | 'word' | 'mixed';

interface StroopSpec {
  colors: readonly ColorWord[];
  congruentRatio: number;
  mode: Mode;
  parTimeMs: number;
}

const CONGRUENT_RATIO_LEGACY: Record<Difficulty, number> = {
  beginner: 0.6, easy: 0.4, medium: 0.2, hard: 0.1,
};
const PAR_TIMES_LEGACY: Record<Difficulty, number> = {
  beginner: 8_000, easy: 6_000, medium: 5_000, hard: 4_000,
};

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function isMode(s: unknown): s is Mode {
  return s === 'color' || s === 'word' || s === 'mixed';
}

function resolveSpec(difficulty: Difficulty, vector: DifficultyVector | undefined): StroopSpec {
  const customColorCount = vector?.custom?.colorCount;
  const colorCount = typeof customColorCount === 'number'
    ? Math.max(2, Math.min(ALL_COLORS.length, Math.floor(customColorCount)))
    : ALL_COLORS.length;
  const customCongruent = vector?.custom?.congruentRatio;
  const customMode = vector?.custom?.mode;
  return {
    colors: ALL_COLORS.slice(0, colorCount),
    congruentRatio: typeof customCongruent === 'number'
      ? Math.max(0, Math.min(1, customCongruent))
      : CONGRUENT_RATIO_LEGACY[difficulty],
    mode: isMode(customMode) ? customMode : 'color',
    parTimeMs: vector?.parTimeMs ?? PAR_TIMES_LEGACY[difficulty],
  };
}

function makeStroopQuestion(
  difficulty: Difficulty,
  vector: DifficultyVector | undefined,
): ExerciseQuestion {
  const spec = resolveSpec(difficulty, vector);
  const congruent = Math.random() < spec.congruentRatio;
  const inkColor = pick(spec.colors);
  const wordText: ColorWord = congruent
    ? inkColor
    : pick(spec.colors.filter((c) => c !== inkColor));

  // Per-question prompt for mixed mode flips between "ink" and "word" so each
  // question forces a fresh inhibition choice — the hardest mechanic this
  // engine offers.
  const effectiveMode: 'color' | 'word' = spec.mode === 'mixed'
    ? (Math.random() < 0.5 ? 'color' : 'word')
    : spec.mode;

  const prompt = effectiveMode === 'color'
    ? 'What COLOR is the text?'
    : 'Which WORD is shown?';
  const answer: ColorWord = effectiveMode === 'color' ? inkColor : wordText;

  // Build a 4-choice answer pool; ensure the correct answer is included.
  const choices = shuffle([...spec.colors]).slice(0, 4) as ColorWord[];
  if (!choices.includes(answer)) {
    choices[Math.floor(Math.random() * choices.length)] = answer;
  }

  return {
    id: `stroop_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt,
    displayText: wordText,
    choices: shuffle(choices),
    payload: { answer, inkColor, wordText, mode: effectiveMode },
  };
}

export const stroopEngine: ExerciseEngine = {
  meta: {
    type: 'stroop',
    title: 'Stroop Test',
    description: 'Name the ink colour, not the word itself.',
    icon: '🎨',
    domain: 'attention',
    category: 'focus',
    interaction: 'multiple-choice',
  },
  generate: (d, count, vector) => Array.from({ length: count }, () => makeStroopQuestion(d, vector)),
  generateOne: (d, vector) => makeStroopQuestion(d, vector),
  parTimeMs: (d, vector) => vector?.parTimeMs ?? PAR_TIMES_LEGACY[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer ?? ''),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
