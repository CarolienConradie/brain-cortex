import { Difficulty, ExerciseQuestion } from '../../types';
import { PAR_TIMES_MS } from '../scoringEngine';
import { ExerciseEngine } from './types';

const RANGES: Record<Difficulty, [number, number]> = {
  beginner: [1, 5],
  easy: [1, 12],
  medium: [5, 40],
  hard: [15, 99],
};

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function makeAddition(difficulty: Difficulty): ExerciseQuestion {
  const [lo, hi] = RANGES[difficulty];
  const a = ri(lo, hi);
  const b = ri(lo, hi);
  return {
    id: `add_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    displayText: `${a} + ${b}`,
    payload: { answer: a + b },
  };
}

/** Quick Add — processing-speed arithmetic (sibling to multiplication). */
export const additionEngine: ExerciseEngine = {
  meta: {
    type: 'addition',
    title: 'Quick Add',
    description: 'Add the two numbers as fast as you can.',
    icon: '➕',
    domain: 'speed',
    category: 'arithmetic',
    interaction: 'numeric-input',
    // Superseded by Mental Math (which covers +, −, ×, ÷ and multi-step).
    hidden: true,
  },
  generate: (d, count) => Array.from({ length: count }, () => makeAddition(d)),
  generateOne: (d) => makeAddition(d),
  parTimeMs: (d) => PAR_TIMES_MS[d],
  isCorrect: (q, raw) => {
    const p = parseInt(raw, 10);
    return !isNaN(p) && p === Number(q.payload?.answer);
  },
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw.trim(),
};
