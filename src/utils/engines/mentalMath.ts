import { Difficulty, ExerciseQuestion } from '../../types';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

/**
 * Mental Math — the unified arithmetic engine. Covers +, −, ×, ÷ at every
 * level, scaling from single-op short-form sums at L1 up to two-op expressions
 * that require order-of-operations awareness at higher levels.
 *
 * Design choices:
 *  - Division always produces an integer result. We pick `b` and the quotient
 *    `q` first, then ask `b * q ÷ b`. No fractions, no rounding.
 *  - Subtraction never produces a negative result by default — small kids /
 *    new players see `7 − 3`, not `3 − 7`. The vector can flip this on for
 *    higher levels via `allowNegative`.
 *  - Two-op expressions are generated as `a op1 b op2 c` and evaluated under
 *    real precedence (× and ÷ before + and −). The engine guarantees the
 *    final answer lands in a sensible integer range so the player isn't
 *    asked for "147 ÷ 7 − 4 × 12".
 *  - The display uses real glyphs (× and ÷) rather than `*` and `/` so the
 *    question reads like a maths textbook.
 */

type Op = '+' | '-' | '×' | '÷';

interface MathVector {
  /** Which operations may be used. Default = all four. */
  ops: Op[];
  /** How many operators (1 = single, 2 = compound expression). */
  opCount: 1 | 2;
  /** Range used for "small" operands (always the multiplier in ×, the divisor in ÷). */
  smallMin: number;
  smallMax: number;
  /** Range used for "large" operands (sums, multiplicands, etc.). */
  largeMin: number;
  largeMax: number;
  /** Allow `a − b` where b > a. */
  allowNegative: boolean;
}

const ri = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Default knobs by legacy Difficulty — fallback when no vector is supplied. */
function defaultVector(d: Difficulty): MathVector {
  switch (d) {
    case 'beginner':
      return { ops: ['+', '-'], opCount: 1, smallMin: 1, smallMax: 5, largeMin: 1, largeMax: 10, allowNegative: false };
    case 'easy':
      return { ops: ['+', '-', '×'], opCount: 1, smallMin: 2, smallMax: 6, largeMin: 2, largeMax: 12, allowNegative: false };
    case 'medium':
      return { ops: ['+', '-', '×', '÷'], opCount: 1, smallMin: 2, smallMax: 9, largeMin: 5, largeMax: 30, allowNegative: false };
    case 'hard':
      return { ops: ['+', '-', '×', '÷'], opCount: 2, smallMin: 2, smallMax: 9, largeMin: 5, largeMax: 30, allowNegative: false };
  }
}

/** Read knobs from the level vector, falling back to Difficulty defaults. */
function resolveVector(d: Difficulty, vector?: DifficultyVector): MathVector {
  const base = defaultVector(d);
  const custom = (vector?.custom ?? {}) as Partial<MathVector>;
  return { ...base, ...custom };
}

/** Generate a single-op problem and return [displayText, answer]. */
function singleOp(v: MathVector): { display: string; answer: number } {
  const op = pick(v.ops);
  switch (op) {
    case '+': {
      const a = ri(v.largeMin, v.largeMax);
      const b = ri(v.smallMin, v.largeMax);
      return { display: `${a} + ${b}`, answer: a + b };
    }
    case '-': {
      const a = ri(v.largeMin, v.largeMax);
      const b = v.allowNegative
        ? ri(v.smallMin, v.largeMax)
        : ri(v.smallMin, Math.min(a, v.largeMax));
      return { display: `${a} − ${b}`, answer: a - b };
    }
    case '×': {
      const a = ri(v.smallMin, v.smallMax);
      const b = ri(v.smallMin, v.smallMax);
      return { display: `${a} × ${b}`, answer: a * b };
    }
    case '÷': {
      // Build from the quotient up so the result is always a clean integer.
      const divisor = ri(Math.max(2, v.smallMin), v.smallMax);
      const quotient = ri(v.smallMin, v.smallMax);
      const dividend = divisor * quotient;
      return { display: `${dividend} ÷ ${divisor}`, answer: quotient };
    }
  }
}

/**
 * Evaluate `a op1 b op2 c` under real precedence. Returns null when the
 * combination would require fractional intermediate results we don't want to
 * surface — caller should re-roll in that case.
 */
function evalTwoOp(a: number, op1: Op, b: number, op2: Op, c: number): number | null {
  // Precedence: × and ÷ bind tighter than + and −.
  const high = (op: Op) => op === '×' || op === '÷';

  if (high(op2) && !high(op1)) {
    // a op1 (b op2 c)
    const rhs = applyOp(b, op2, c);
    if (rhs === null) return null;
    return applyOp(a, op1, rhs);
  }
  // Otherwise evaluate left-to-right (covers same-precedence and all-high cases).
  const left = applyOp(a, op1, b);
  if (left === null) return null;
  return applyOp(left, op2, c);
}

function applyOp(x: number, op: Op, y: number): number | null {
  switch (op) {
    case '+': return x + y;
    case '-': return x - y;
    case '×': return x * y;
    case '÷': return y === 0 || x % y !== 0 ? null : x / y;
  }
}

/**
 * Generate a two-op problem. Up to 30 attempts to find a combination that
 * yields a non-negative integer answer in [-50, 200] — well within mental-math
 * range. Falls back to a single-op problem if no valid combination is found.
 */
function twoOp(v: MathVector): { display: string; answer: number } {
  for (let i = 0; i < 30; i++) {
    const op1 = pick(v.ops);
    const op2 = pick(v.ops);
    // For division we need clean integer roots — bias operand choice.
    const a = op1 === '×' || op1 === '÷' ? ri(v.smallMin, v.smallMax) : ri(v.largeMin, v.largeMax);
    const b = op1 === '÷' || op2 === '×' ? ri(v.smallMin, v.smallMax) : ri(v.smallMin, v.largeMax);
    const c = op2 === '×' || op2 === '÷' ? ri(v.smallMin, v.smallMax) : ri(v.smallMin, v.largeMax);
    const answer = evalTwoOp(a, op1, b, op2, c);
    if (answer === null) continue;
    if (!Number.isInteger(answer)) continue;
    if (!v.allowNegative && answer < 0) continue;
    if (answer < -50 || answer > 200) continue;
    return { display: `${a} ${op1} ${b} ${op2} ${c}`, answer };
  }
  return singleOp(v);
}

function makeMathQuestion(d: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const v = resolveVector(d, vector);
  const { display, answer } = v.opCount === 2 ? twoOp(v) : singleOp(v);
  return {
    id: `math_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    displayText: display,
    payload: { answer },
  };
}

/** Reference par time per question (ms) keyed to legacy Difficulty. */
const PAR_TIMES: Record<Difficulty, number> = {
  beginner: 12_000,
  easy: 10_000,
  medium: 8_000,
  hard: 6_000,
};

export const mentalMathEngine: ExerciseEngine = {
  meta: {
    type: 'mental-math',
    title: 'Mental Math',
    description: 'Mix of +, −, ×, ÷ — single steps at first, two-step expressions later.',
    icon: '🧮',
    domain: 'speed',
    category: 'arithmetic',
    interaction: 'numeric-input',
  },
  generate: (d, count, vector) =>
    Array.from({ length: count }, () => makeMathQuestion(d, vector)),
  generateOne: (d, vector) => makeMathQuestion(d, vector),
  parTimeMs: (d, vector) => vector?.parTimeMs ?? PAR_TIMES[d],
  isCorrect: (q, raw) => {
    const parsed = parseInt(raw, 10);
    return !isNaN(parsed) && parsed === Number(q.payload?.answer);
  },
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw.trim(),
};
