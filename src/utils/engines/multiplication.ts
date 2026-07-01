import { MultiplicationQuestion } from '../../types';
import { generateQuestions, OperandRange, operandRangeFor } from '../questionGenerator';
import { PAR_TIMES_MS } from '../scoringEngine';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

/**
 * Multiplication — trains processing speed via timed mental arithmetic.
 *
 * When a `DifficultyVector` is supplied (level-driven session), the engine
 * reads par time and operand range from it. When omitted, falls back to the
 * legacy Difficulty-keyed defaults so existing callers (CAT step, workouts,
 * mistake-replay) keep working unchanged.
 */
function rangeFromVector(vector: DifficultyVector | undefined, difficulty: import('../../types').Difficulty): OperandRange {
  const fallback = operandRangeFor(difficulty);
  const custom = vector?.custom;
  if (!custom) return fallback;
  const a = custom.aRange as Partial<{ min: number; max: number }> | undefined;
  const b = custom.bRange as Partial<{ min: number; max: number }> | undefined;
  return {
    aMin: a?.min ?? fallback.aMin,
    aMax: a?.max ?? fallback.aMax,
    bMin: b?.min ?? fallback.bMin,
    bMax: b?.max ?? fallback.bMax,
  };
}

export const multiplicationEngine: ExerciseEngine = {
  meta: {
    type: 'multiplication',
    title: 'Times Tables',
    description: 'Solve multiplication problems against the clock.',
    icon: '✖️',
    domain: 'speed',
    category: 'arithmetic',
    interaction: 'numeric-input',
    // Superseded by Mental Math (which covers ×, ÷ at every level plus mixed
    // formats). Kept registered so historical sessions still render in
    // Analytics.
    hidden: true,
  },

  generate(difficulty, count, vector) {
    return generateQuestions('multiplication', difficulty, count, rangeFromVector(vector, difficulty));
  },

  generateOne(difficulty, vector) {
    return generateQuestions('multiplication', difficulty, 1, rangeFromVector(vector, difficulty))[0];
  },

  parTimeMs(difficulty, vector) {
    return vector?.parTimeMs ?? PAR_TIMES_MS[difficulty];
  },

  isCorrect(question, rawAnswer) {
    const q = question as MultiplicationQuestion;
    const parsed = parseInt(rawAnswer, 10);
    return !isNaN(parsed) && parsed === q.answer;
  },

  correctAnswerLabel(question) {
    return String((question as MultiplicationQuestion).answer);
  },

  formatUserAnswer(rawAnswer) {
    return rawAnswer.trim();
  },
};
