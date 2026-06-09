import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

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

function opsFor(difficulty: Difficulty): Op[] {
  if (difficulty === 'beginner') return ['+', '−'];
  if (difficulty === 'easy') return ['+', '−', '×'];
  return ['+', '−', '×', '÷'];
}

function makeEquationFix(difficulty: Difficulty): ExerciseQuestion {
  const ops = opsFor(difficulty);
  const op = ops[Math.floor(Math.random() * ops.length)];
  const range = difficulty === 'beginner' ? 9 : difficulty === 'easy' ? 12 : 15;

  let a = ri(2, range);
  let b = ri(2, range);
  if (op === '−' && b > a) [a, b] = [b, a];           // keep result non-negative
  if (op === '÷') { a = a * b; }                       // keep division integer

  const c = apply(a, op, b);
  return {
    id: `eqfix_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'Pick the missing operator',
    displayText: `${a}  ?  ${b}  =  ${c}`,
    choices: shuffle(['+', '−', '×', '÷']),
    payload: { answer: op },
  };
}

const TIME_LIMITS: Record<Difficulty, number> = { beginner: 14_000, easy: 13_000, medium: 12_000, hard: 11_000 };

/** Equation Fix — choose the operator that makes the equation true. */
export const equationFixEngine: ExerciseEngine = {
  meta: {
    type: 'equation-fix',
    title: 'Equation Fix',
    description: 'Pick the operator that makes the sum correct.',
    icon: '🧮',
    domain: 'reasoning',
    category: 'logic',
    interaction: 'multiple-choice',
  },
  generate: (d, count) => Array.from({ length: count }, () => makeEquationFix(d)),
  generateOne: (d) => makeEquationFix(d),
  timeLimitMs: (d) => TIME_LIMITS[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
