import { Difficulty, ExerciseQuestion } from '../../types';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

/**
 * Pattern Recognition — trains reasoning. Show a number sequence, pick the next term.
 *
 * Vector-aware: levels pick which rule generators are allowed, how many
 * distractors appear, and the par time. Without a vector, falls back to the
 * legacy Difficulty-keyed defaults so non-level callers (workouts,
 * mistake-replay) keep working.
 */

type RuleId = 'arith-small' | 'arith-large' | 'increasing-diff' | 'geometric';

interface PatternSpec {
  /** Which rule generators are allowed. Picked uniformly at random. */
  rules: RuleId[];
  /** Number of distractor options (correct answer + N distractors). */
  distractorCount: number;
  /** Par time used to scale speed points. */
  parTimeMs: number;
}

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// ─── Rule generators — each returns 5 terms ─────────────────────────────────

function arithmetic(stepMin: number, stepMax: number): number[] {
  const step = ri(stepMin, stepMax);
  const start = ri(1, 9);
  return [0, 1, 2, 3, 4].map((i) => start + i * step);
}

function geometric(): number[] {
  const ratio = ri(2, 3);
  const start = ri(2, 4);
  return [0, 1, 2, 3, 4].map((i) => start * ratio ** i);
}

function increasingDiff(): number[] {
  const start = ri(1, 6);
  const d0 = ri(1, 3);
  const terms = [start];
  let cur = start;
  for (let i = 0; i < 4; i++) {
    cur += d0 + i;
    terms.push(cur);
  }
  return terms;
}

function generateByRule(rule: RuleId): number[] {
  switch (rule) {
    case 'arith-small':     return arithmetic(1, 4);
    case 'arith-large':     return arithmetic(3, 9);
    case 'increasing-diff': return increasingDiff();
    case 'geometric':       return geometric();
  }
}

// ─── Legacy Difficulty defaults — kept identical to pre-vector behaviour ────

const TIME_LIMITS: Record<Difficulty, number> = { beginner: 14_000, easy: 12_000, medium: 11_000, hard: 10_000 };

function legacySpec(difficulty: Difficulty): PatternSpec {
  if (difficulty === 'beginner') return { rules: ['arith-small'], distractorCount: 3, parTimeMs: TIME_LIMITS.beginner };
  if (difficulty === 'easy')     return { rules: ['arith-small'], distractorCount: 3, parTimeMs: TIME_LIMITS.easy };
  if (difficulty === 'medium')   return { rules: ['arith-large', 'increasing-diff'], distractorCount: 3, parTimeMs: TIME_LIMITS.medium };
  /* hard */                     return { rules: ['arith-large', 'increasing-diff', 'geometric'], distractorCount: 3, parTimeMs: TIME_LIMITS.hard };
}

function isRuleId(s: unknown): s is RuleId {
  return s === 'arith-small' || s === 'arith-large' || s === 'increasing-diff' || s === 'geometric';
}

function resolveSpec(difficulty: Difficulty, vector: DifficultyVector | undefined): PatternSpec {
  const legacy = legacySpec(difficulty);
  if (!vector) return legacy;
  const customRules = vector.custom?.rules;
  const rules: RuleId[] = Array.isArray(customRules) && customRules.every(isRuleId)
    ? (customRules as RuleId[])
    : legacy.rules;
  return {
    rules,
    distractorCount: vector.distractorCount ?? legacy.distractorCount,
    parTimeMs: vector.parTimeMs ?? legacy.parTimeMs,
  };
}

// ─── Choice building ────────────────────────────────────────────────────────

function buildChoices(answer: number, distractorCount: number): string[] {
  const distractors = new Set<number>();
  // Offsets close to the answer make plausible decoys.
  for (const d of shuffle([1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6])) {
    const cand = answer + d;
    if (cand !== answer && cand > 0) distractors.add(cand);
    if (distractors.size >= distractorCount) break;
  }
  // Fill any remaining slots with farther-out candidates.
  let extra = answer + 7;
  while (distractors.size < distractorCount) {
    if (extra !== answer && extra > 0) distractors.add(extra);
    extra++;
  }
  return shuffle([answer, ...distractors]).map(String);
}

function makePatternQuestion(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const spec = resolveSpec(difficulty, vector);
  const rule = spec.rules[Math.floor(Math.random() * spec.rules.length)];
  const terms = generateByRule(rule);
  const answer = terms[4];
  const shown = terms.slice(0, 4);
  return {
    id: `pattern_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    displayText: `${shown.join(',  ')},  ?`,
    choices: buildChoices(answer, spec.distractorCount),
    payload: { answer, rule },
  };
}

export const patternEngine: ExerciseEngine = {
  meta: {
    type: 'pattern',
    title: 'Pattern Finder',
    description: 'Spot the rule and pick the number that comes next.',
    icon: '🧩',
    domain: 'reasoning',
    category: 'logic',
    interaction: 'multiple-choice',
  },

  generate(difficulty, count, vector) {
    return Array.from({ length: count }, () => makePatternQuestion(difficulty, vector));
  },

  generateOne(difficulty, vector) {
    return makePatternQuestion(difficulty, vector);
  },

  parTimeMs(difficulty, vector) {
    return vector?.parTimeMs ?? TIME_LIMITS[difficulty];
  },

  isCorrect(question, rawAnswer) {
    return rawAnswer === String(question.payload?.answer);
  },

  correctAnswerLabel(question) {
    return String(question.payload?.answer ?? '');
  },

  formatUserAnswer(rawAnswer) {
    return rawAnswer;
  },
};
