import { Difficulty, ExerciseQuestion } from '../../types';
import { DifficultyVector } from './levelSpec';
import { pickFresh, wasShownRecently, markShown } from './recentItems';
import { ExerciseEngine } from './types';

/**
 * Pattern Recognition — trains reasoning. Show a number sequence, pick the next term.
 *
 * Vector-aware: levels pick which rule generators are allowed, how many
 * distractors appear, and the par time. Without a vector, falls back to the
 * legacy Difficulty-keyed defaults so non-level callers (workouts,
 * mistake-replay) keep working.
 */

type RuleId =
  | 'arith-small'
  | 'arith-large'
  | 'increasing-diff'
  | 'geometric'
  | 'alternating'
  | 'fibonacci'
  | 'multiply-add'
  | 'squares';

interface PatternSpec {
  /** Which rule generators are allowed. Picked uniformly at random. */
  rules: RuleId[];
  /** Number of distractor options (correct answer + N distractors). */
  distractorCount: number;
  /** Par time used to scale speed points. */
  parTimeMs: number;
}

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

/** Random int in [min, max] excluding 0 — for steps that may run downward. */
function riSigned(min: number, max: number): number {
  const mag = ri(min, max);
  return Math.random() < 0.35 ? -mag : mag;
}

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// ─── Rule generators — each returns 5 terms ─────────────────────────────────
//
// Every generator's parameter space is deliberately wide. The original set had
// four rules drawn from tiny spaces — level 1 could produce only 36 distinct
// questions in total (start 1–9 × step 1–4) and `geometric` only 6, so a daily
// 10-question session churned through the entire universe in days and the
// exercise felt like the same handful of problems on repeat.

/** Constant step, which may run downward. */
function arithmetic(stepMin: number, stepMax: number, startMax: number): number[] {
  const step = riSigned(stepMin, stepMax);
  // Keep every term positive when the sequence descends.
  const start = step < 0 ? ri(Math.abs(step) * 4 + 1, Math.abs(step) * 4 + startMax) : ri(1, startMax);
  return [0, 1, 2, 3, 4].map((i) => start + i * step);
}

function geometric(): number[] {
  const ratio = ri(2, 4);
  const start = ri(2, 9);
  return [0, 1, 2, 3, 4].map((i) => start * ratio ** i);
}

function increasingDiff(): number[] {
  const start = ri(1, 12);
  const d0 = ri(1, 5);
  const accel = ri(1, 3);
  const terms = [start];
  let cur = start;
  for (let i = 0; i < 4; i++) {
    cur += d0 + i * accel;
    terms.push(cur);
  }
  return terms;
}

/** Up a lot, down a little — the step alternates sign. */
function alternating(): number[] {
  const up = ri(3, 12);
  const down = ri(1, up - 1);
  const start = ri(1, 15);
  const terms = [start];
  let cur = start;
  for (let i = 0; i < 4; i++) {
    cur += i % 2 === 0 ? up : -down;
    terms.push(cur);
  }
  return terms;
}

/** Each term is the sum of the previous two. */
function fibonacci(): number[] {
  let a = ri(1, 12);
  let b = ri(1, 12);
  const terms = [a, b];
  for (let i = 0; i < 3; i++) {
    const next = a + b;
    terms.push(next);
    a = b;
    b = next;
  }
  return terms;
}

/** Each term is the previous one times m, plus c. */
function multiplyAdd(): number[] {
  const m = ri(2, 3);
  const c = ri(1, 6);
  const start = ri(1, 8);
  const terms = [start];
  let cur = start;
  for (let i = 0; i < 4; i++) {
    cur = cur * m + c;
    terms.push(cur);
  }
  return terms;
}

/** Perfect squares, optionally offset — a shape rather than a step. */
function squares(): number[] {
  const from = ri(1, 6);
  const offset = ri(0, 8);
  return [0, 1, 2, 3, 4].map((i) => (from + i) ** 2 + offset);
}

function generateByRule(rule: RuleId): number[] {
  switch (rule) {
    case 'arith-small':     return arithmetic(1, 6, 25);
    case 'arith-large':     return arithmetic(6, 15, 30);
    case 'increasing-diff': return increasingDiff();
    case 'geometric':       return geometric();
    case 'alternating':     return alternating();
    case 'fibonacci':       return fibonacci();
    case 'multiply-add':    return multiplyAdd();
    case 'squares':         return squares();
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

const RULE_IDS: RuleId[] = [
  'arith-small', 'arith-large', 'increasing-diff', 'geometric',
  'alternating', 'fibonacci', 'multiply-add', 'squares',
];

function isRuleId(s: unknown): s is RuleId {
  return RULE_IDS.includes(s as RuleId);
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
  // Offsets scale with the answer's magnitude. A fixed ±1…6 made the decoys
  // absurd once a geometric or multiply-add sequence reached the hundreds —
  // "1024 or 1025?" is a typo check, not a reasoning question.
  const unit = Math.max(1, Math.round(Math.abs(answer) * 0.06));
  for (const d of shuffle([1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6])) {
    const cand = answer + d * unit;
    if (cand !== answer && cand > 0) distractors.add(cand);
    if (distractors.size >= distractorCount) break;
  }
  // Fill any remaining slots with farther-out candidates.
  let extra = answer + 7 * unit;
  while (distractors.size < distractorCount) {
    if (extra !== answer && extra > 0) distractors.add(extra);
    extra += unit;
  }
  return shuffle([answer, ...distractors]).map(String);
}

function makePatternQuestion(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const spec = resolveSpec(difficulty, vector);
  // Rotate the rule itself through the level's set rather than picking
  // uniformly at random every time, so a 10-question session actually shows
  // every rule the level offers instead of landing on one three times running.
  const rule = pickFresh(`pattern-rule:${spec.rules.join('+')}`, spec.rules, (r) => r);
  // Re-roll a sequence we've shown recently. Generators are wide enough that
  // this almost never loops, but it's what keeps day-to-day repeats away.
  let terms = generateByRule(rule);
  for (let i = 0; i < 6 && wasShownRecently(rule, terms); i++) {
    terms = generateByRule(rule);
  }
  markShown(rule, terms);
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
