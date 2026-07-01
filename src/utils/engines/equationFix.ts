import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';
import { DifficultyVector } from './levelSpec';

type Op = '+' | '−' | '×' | '÷';

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function apply(a: number, op: Op, b: number): number {
  switch (op) {
    case '+': return a + b;
    case '−': return a - b;
    case '×': return a * b;
    case '÷': return a / b;
  }
}

function resolveParams(difficulty: Difficulty, vector?: DifficultyVector) {
  const custom = vector?.custom ?? {};
  const ops: Op[] = (custom.ops as Op[]) ?? (
    difficulty === 'beginner' ? ['+', '−']
    : difficulty === 'easy' ? ['+', '−', '×']
    : ['+', '−', '×', '÷']
  );
  const range = (custom.range as number) ?? (difficulty === 'beginner' ? 9 : difficulty === 'easy' ? 12 : 15);
  const twoStep = (custom.twoStep as boolean) ?? false;
  return { ops, range, twoStep };
}

function makeSingleStep(ops: Op[], range: number): { display: string; answer: Op } {
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a = ri(2, range);
  let b = ri(2, range);
  if (op === '−' && b > a) [a, b] = [b, a];
  if (op === '÷') { a = a * b; }
  const c = apply(a, op, b);
  return { display: `${a}  ?  ${b}  =  ${c}`, answer: op };
}

function makeTwoStep(ops: Op[], range: number): { display: string; answer: Op } {
  const op1 = ops[Math.floor(Math.random() * ops.length)];
  const opMissing = ops[Math.floor(Math.random() * ops.length)];

  let a = ri(2, Math.min(range, 12));
  let b = ri(2, Math.min(range, 12));
  if (op1 === '−' && b > a) [a, b] = [b, a];
  if (op1 === '÷') { a = a * b; }
  const mid = apply(a, op1, b);

  let c = ri(2, Math.min(range, 10));
  let adjustedMid = mid;
  if (opMissing === '−' && c > adjustedMid) [adjustedMid, c] = [c, adjustedMid];
  if (opMissing === '÷') {
    c = Math.max(2, c);
    adjustedMid = adjustedMid * c;
  }

  const result = apply(adjustedMid, opMissing, c);
  if (!Number.isFinite(result) || !Number.isInteger(result)) {
    return makeSingleStep(ops, range);
  }
  return { display: `(${a} ${op1} ${b})  ?  ${c}  =  ${result}`, answer: opMissing };
}

function makeEquationFix(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const { ops, range, twoStep } = resolveParams(difficulty, vector);
  const { display, answer } = twoStep && Math.random() < 0.6
    ? makeTwoStep(ops, range)
    : makeSingleStep(ops, range);

  return {
    id: `eqfix_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'Pick the missing operator',
    displayText: display,
    choices: shuffle(['+', '−', '×', '÷']),
    payload: { answer },
  };
}

const TIME_LIMITS: Record<Difficulty, number> = { beginner: 14_000, easy: 13_000, medium: 12_000, hard: 11_000 };

export const equationFixEngine: ExerciseEngine = {
  meta: {
    type: 'equation-fix',
    title: 'Equation Fix',
    description: 'Pick the operator that makes the sum correct.',
    icon: '🧮',
    domain: 'reasoning',
    category: 'logic',
    interaction: 'multiple-choice',
    // Retired — overlaps with Mental Math's missing-operator format, and
    // Pattern is now the single reasoning anchor.
    hidden: true,
  },
  generate: (d, count, vector) => Array.from({ length: count }, () => makeEquationFix(d, vector)),
  generateOne: (d, vector) => makeEquationFix(d, vector),
  parTimeMs: (d, vector) => vector?.parTimeMs ?? TIME_LIMITS[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
