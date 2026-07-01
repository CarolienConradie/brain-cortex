import { Difficulty, ExerciseQuestion } from '../../types';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

/**
 * Mental Math — the unified arithmetic engine. Inspired by Duolingo Math's
 * approach of mixing several question *formats* inside a single session so
 * the same drill never feels like the same drill twice. Four formats live
 * side-by-side here:
 *
 *   - `solve`    — classic `5 + 4 = ?`. Numeric input.
 *   - `missingOp`— `5 ? 4 = 9` — player picks the operator. Multiple choice.
 *   - `compare`  — `5 + 4 ___ 6 + 2` — pick <, >, or =. Multiple choice.
 *   - `word`     — "You had 8 cookies, ate 3. How many left?" (L1 friendly).
 *                  Numeric input with conversational framing.
 *
 * Each level's `formats` list controls which formats can be picked for a given
 * question. The engine spins the wheel per question so a 10-question session
 * sees 3–4 of them — much more like a Duolingo lesson than a flash-card grind.
 *
 * Other invariants kept from the original engine:
 *   - Division always produces an integer (no fractions).
 *   - Subtraction never goes negative unless `allowNegative` is set.
 *   - Two-op expressions are evaluated under real PEMDAS precedence.
 */

type Op = '+' | '-' | '×' | '÷';
type Format = 'solve' | 'missingOp' | 'compare' | 'word';

interface MathVector {
  /** Which arithmetic operations may appear. */
  ops: Op[];
  /**
   * How many operators in a "solve" expression. 1 = single op, 2 = compound
   * (PEMDAS matters), 3 = three-step chain. Higher numbers are the engine's
   * primary "more depth" lever for top-tier levels.
   */
  opCount: 1 | 2 | 3;
  /** "Small" operand range (multipliers, divisors). */
  smallMin: number;
  smallMax: number;
  /** "Large" operand range (addition/subtraction). */
  largeMin: number;
  largeMax: number;
  /** Allow `a − b` where b > a. */
  allowNegative: boolean;
  /** Which question formats this level draws from. */
  formats: Format[];
  /** Optional bias weights — same length as `formats`. */
  formatWeights?: number[];
}

const ri = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Weighted pick — falls back to uniform if weights are missing/mismatched. */
function pickFormat(formats: Format[], weights?: number[]): Format {
  if (!weights || weights.length !== formats.length) return pick(formats);
  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < formats.length; i++) {
    r -= weights[i];
    if (r <= 0) return formats[i];
  }
  return formats[formats.length - 1];
}

/** Default knobs by legacy Difficulty — used when no vector is supplied. */
function defaultVector(d: Difficulty): MathVector {
  switch (d) {
    case 'beginner':
      return {
        ops: ['+', '-'], opCount: 1,
        smallMin: 1, smallMax: 5, largeMin: 1, largeMax: 10,
        allowNegative: false,
        formats: ['solve', 'word'],
      };
    case 'easy':
      return {
        ops: ['+', '-', '×'], opCount: 1,
        smallMin: 2, smallMax: 6, largeMin: 2, largeMax: 12,
        allowNegative: false,
        formats: ['solve', 'missingOp'],
      };
    case 'medium':
      return {
        ops: ['+', '-', '×', '÷'], opCount: 1,
        smallMin: 2, smallMax: 9, largeMin: 5, largeMax: 30,
        allowNegative: false,
        formats: ['solve', 'missingOp', 'compare'],
      };
    case 'hard':
      return {
        ops: ['+', '-', '×', '÷'], opCount: 2,
        smallMin: 2, smallMax: 9, largeMin: 5, largeMax: 30,
        allowNegative: false,
        formats: ['solve', 'missingOp', 'compare'],
      };
  }
}

function resolveVector(d: Difficulty, vector?: DifficultyVector): MathVector {
  const base = defaultVector(d);
  const custom = (vector?.custom ?? {}) as Partial<MathVector>;
  return { ...base, ...custom };
}

// ─── Expression building ─────────────────────────────────────────────────────

function singleOp(v: MathVector): { display: string; answer: number; aOp: { a: number; op: Op; b: number } } {
  const op = pick(v.ops);
  switch (op) {
    case '+': {
      const a = ri(v.largeMin, v.largeMax);
      const b = ri(v.smallMin, v.largeMax);
      return { display: `${a} + ${b}`, answer: a + b, aOp: { a, op, b } };
    }
    case '-': {
      const a = ri(v.largeMin, v.largeMax);
      const b = v.allowNegative
        ? ri(v.smallMin, v.largeMax)
        : ri(v.smallMin, Math.min(a, v.largeMax));
      return { display: `${a} − ${b}`, answer: a - b, aOp: { a, op, b } };
    }
    case '×': {
      const a = ri(v.smallMin, v.smallMax);
      const b = ri(v.smallMin, v.smallMax);
      return { display: `${a} × ${b}`, answer: a * b, aOp: { a, op, b } };
    }
    case '÷': {
      const divisor = ri(Math.max(2, v.smallMin), v.smallMax);
      const quotient = ri(v.smallMin, v.smallMax);
      const dividend = divisor * quotient;
      return { display: `${dividend} ÷ ${divisor}`, answer: quotient, aOp: { a: dividend, op, b: divisor } };
    }
  }
}

function applyOp(x: number, op: Op, y: number): number | null {
  switch (op) {
    case '+': return x + y;
    case '-': return x - y;
    case '×': return x * y;
    case '÷': return y === 0 || x % y !== 0 ? null : x / y;
  }
}

function twoOp(v: MathVector): { display: string; answer: number } {
  return chainedOps(v, 2);
}

/**
 * Evaluate an `a op1 b op2 c op3 d …` expression with real PEMDAS precedence
 * (× and ÷ bind tighter than + and −). Returns null when any division would
 * produce a non-integer intermediate.
 */
function evalChain(operands: number[], ops: Op[]): number | null {
  // Pass 1: resolve all × / ÷ left-to-right by collapsing adjacent pairs.
  const nums = [...operands];
  const opsLeft = [...ops];
  let i = 0;
  while (i < opsLeft.length) {
    const op = opsLeft[i];
    if (op === '×' || op === '÷') {
      const res = applyOp(nums[i], op, nums[i + 1]);
      if (res === null) return null;
      nums.splice(i, 2, res);
      opsLeft.splice(i, 1);
    } else {
      i++;
    }
  }
  // Pass 2: resolve remaining + / − left-to-right.
  let acc = nums[0];
  for (let j = 0; j < opsLeft.length; j++) {
    const res = applyOp(acc, opsLeft[j], nums[j + 1]);
    if (res === null) return null;
    acc = res;
  }
  return acc;
}

/**
 * Generic chained-operator builder. Handles 2-op and 3-op expressions with
 * the same rejection rules: integer-only, no negatives unless allowed, final
 * answer in a sane mental-math range. Falls back to single-op if 40 attempts
 * fail to find a clean combination (rare).
 */
function chainedOps(v: MathVector, opCount: number): { display: string; answer: number } {
  const upperLimit = opCount >= 3 ? 400 : 200;
  for (let attempt = 0; attempt < 40; attempt++) {
    const ops: Op[] = Array.from({ length: opCount }, () => pick(v.ops));
    const operands: number[] = [];
    // Operand sizing: an operand to the *left* of a × or ÷ is constrained
    // to the small range, otherwise it pulls from the large range. Helps
    // keep intermediate values inside something a player can actually do
    // in their head.
    for (let i = 0; i <= opCount; i++) {
      const usedAsSmall =
        (i < opCount && (ops[i] === '×' || ops[i] === '÷')) ||
        (i > 0 && (ops[i - 1] === '×' || ops[i - 1] === '÷'));
      operands.push(usedAsSmall ? ri(v.smallMin, v.smallMax) : ri(v.largeMin, v.largeMax));
    }
    const answer = evalChain(operands, ops);
    if (answer === null) continue;
    if (!Number.isInteger(answer)) continue;
    if (!v.allowNegative && answer < 0) continue;
    if (answer < -50 || answer > upperLimit) continue;
    const display = operands.reduce((s, n, idx) =>
      idx === 0 ? `${n}` : `${s} ${ops[idx - 1]} ${n}`, '');
    return { display, answer };
  }
  // Fallback — single op never fails.
  const { display, answer } = singleOp(v);
  return { display, answer };
}

// ─── Format builders — each returns an ExerciseQuestion ──────────────────────

function buildSolve(v: MathVector): ExerciseQuestion {
  const r = v.opCount >= 2 ? chainedOps(v, v.opCount) : singleOp(v);
  return {
    id: `math_solve_${Date.now()}_${Math.floor(Math.random() * 1e5)}`,
    displayText: r.display,
    payload: { answer: r.answer, format: 'solve' },
    interaction: 'numeric-input',
  };
}

function buildMissingOp(v: MathVector): ExerciseQuestion {
  // Always single-op here — guessing the operator on a two-op expression is
  // ambiguous (multiple correct ops can produce the same value once chained).
  // Up to 20 attempts to find a triple where exactly *one* operator from the
  // vector reproduces the answer. e.g. `4 ? 1 = 4` is rejected because both
  // × and ÷ would satisfy it.
  let r = singleOp(v);
  for (let attempt = 0; attempt < 20; attempt++) {
    const ambiguous = v.ops.some(
      (o) => o !== r.aOp.op && applyOp(r.aOp.a, o, r.aOp.b) === r.answer,
    );
    if (!ambiguous) break;
    r = singleOp(v);
  }
  const others = v.ops.filter((o) => o !== r.aOp.op);
  const distractors: Op[] = others
    .slice()
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  const choices = [r.aOp.op, ...distractors].sort(() => Math.random() - 0.5);
  return {
    id: `math_op_${Date.now()}_${Math.floor(Math.random() * 1e5)}`,
    prompt: 'Pick the missing operator',
    displayText: `${r.aOp.a}  ?  ${r.aOp.b}  =  ${r.answer}`,
    choices: choices.map(String),
    payload: { answer: r.aOp.op, format: 'missingOp' },
    interaction: 'multiple-choice',
  };
}

function buildCompare(v: MathVector): ExerciseQuestion {
  // Build two independent expressions (single-op each) and ask which is bigger.
  // Re-roll if both sides come out identical too often — a "=" answer is rarer
  // than </> so we want it to genuinely happen but not dominate.
  const left = singleOp(v);
  let right = singleOp(v);
  // ~1 in 4 chance to force an equal pair (rare but it should be possible).
  if (Math.random() < 0.25) {
    right = { display: left.display.replace(/\s+/g, ' '), answer: left.answer, aOp: left.aOp };
  }
  const cmp = left.answer < right.answer ? '<' : left.answer > right.answer ? '>' : '=';
  const choices = ['<', '=', '>'];
  return {
    id: `math_cmp_${Date.now()}_${Math.floor(Math.random() * 1e5)}`,
    prompt: 'Which is bigger?',
    displayText: `${left.display}    ?    ${right.display}`,
    choices,
    payload: { answer: cmp, format: 'compare' },
    interaction: 'multiple-choice',
  };
}

// Friendly word-problem templates keyed to operation. Each noun comes in a
// (singular, plural) pair so we render "1 coin" instead of "1 coins" — a small
// detail but the kind of thing that makes the app feel less robotic.
const NOUNS: Array<[string, string]> = [
  ['cookie', 'cookies'],
  ['apple', 'apples'],
  ['sticker', 'stickers'],
  ['marble', 'marbles'],
  ['coin', 'coins'],
  ['pencil', 'pencils'],
  ['card', 'cards'],
  ['grape', 'grapes'],
];
const nounFor = (n: number, [s, p]: [string, string]) => `${n} ${n === 1 ? s : p}`;

function buildWord(v: MathVector): ExerciseQuestion {
  // Word problems use only + and − for now — multiplication and division
  // word problems need different sentence structures we haven't authored yet.
  const wordOps: Op[] = (v.ops.filter((o) => o === '+' || o === '-') as Op[]);
  const op: Op = wordOps.length > 0 ? pick(wordOps) : '+';
  const noun = pick(NOUNS);
  if (op === '+') {
    const a = ri(v.largeMin, v.largeMax);
    const b = ri(v.smallMin, v.largeMax);
    return {
      id: `math_word_${Date.now()}_${Math.floor(Math.random() * 1e5)}`,
      prompt: 'How many in total?',
      displayText: `You have ${nounFor(a, noun)} and find ${b} more.`,
      payload: { answer: a + b, format: 'word' },
      interaction: 'numeric-input',
    };
  }
  // Subtraction — ensure non-negative when allowNegative is off.
  const a = ri(Math.max(v.largeMin, 3), v.largeMax);
  const b = v.allowNegative ? ri(v.smallMin, v.largeMax) : ri(1, Math.min(a, v.largeMax));
  return {
    id: `math_word_${Date.now()}_${Math.floor(Math.random() * 1e5)}`,
    prompt: 'How many are left?',
    displayText: `You had ${nounFor(a, noun)}, gave away ${b}.`,
    payload: { answer: a - b, format: 'word' },
    interaction: 'numeric-input',
  };
}

// ─── Top-level question generation ───────────────────────────────────────────

function makeMathQuestion(d: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const v = resolveVector(d, vector);
  // For 2-op and 3-op levels, force `solve` — missingOp/compare don't apply
  // cleanly to chained expressions. The other formats still appear at lower
  // levels.
  const allowed: Format[] = v.opCount >= 2 ? ['solve'] : v.formats;
  const format = pickFormat(allowed, v.formatWeights);
  switch (format) {
    case 'missingOp': return buildMissingOp(v);
    case 'compare':   return buildCompare(v);
    case 'word':      return buildWord(v);
    case 'solve':
    default:          return buildSolve(v);
  }
}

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
    description: 'Mix of +, −, ×, ÷ — solve, find the missing operator, compare expressions.',
    icon: '🧮',
    domain: 'speed',
    category: 'arithmetic',
    // Default interaction is numeric-input; questions may override per-format.
    interaction: 'numeric-input',
  },
  generate: (d, count, vector) =>
    Array.from({ length: count }, () => makeMathQuestion(d, vector)),
  generateOne: (d, vector) => makeMathQuestion(d, vector),
  parTimeMs: (d, vector) => vector?.parTimeMs ?? PAR_TIMES[d],
  isCorrect: (q, raw) => {
    const format = String(q.payload?.format ?? 'solve');
    if (format === 'missingOp' || format === 'compare') {
      return raw === String(q.payload?.answer ?? '');
    }
    const parsed = parseInt(raw, 10);
    return !isNaN(parsed) && parsed === Number(q.payload?.answer);
  },
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw.trim(),
};
