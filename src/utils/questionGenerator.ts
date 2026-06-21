import { Difficulty, ExerciseType, MultiplicationQuestion } from '../types';

export interface OperandRange {
  aMin: number;
  aMax: number;
  bMin: number;
  bMax: number;
}

const RANGES: Record<Difficulty, OperandRange> = {
  beginner: { aMin: 2,  aMax: 3,  bMin: 2,  bMax: 5  },
  easy:     { aMin: 2,  aMax: 5,  bMin: 2,  bMax: 10 },
  medium:   { aMin: 3,  aMax: 9,  bMin: 3,  bMax: 12 },
  hard:     { aMin: 7,  aMax: 15, bMin: 7,  bMax: 15 },
};

/** Operand range for a given legacy difficulty — exported for engines that
 *  need to compose it with vector-derived ranges. */
export function operandRangeFor(difficulty: Difficulty): OperandRange {
  return RANGES[difficulty];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateMultiplicationQuestion(
  range: OperandRange,
  index: number
): MultiplicationQuestion {
  const { aMin, aMax, bMin, bMax } = range;
  const a = randInt(aMin, aMax);
  const b = randInt(bMin, bMax);
  return {
    id: `q_${index}_${Date.now()}`,
    type: 'multiplication',
    a,
    b,
    answer: a * b,
    displayText: `${a} × ${b}`,
  };
}

/**
 * Generates `count` unique questions (no duplicate a×b pairs).
 *
 * Callers can pass an explicit `range` override (level-driven exercises read
 * it from the level's DifficultyVector). When omitted, the legacy
 * Difficulty-keyed table is used so unmigrated callers behave as before.
 */
export function generateQuestions(
  _type: ExerciseType,
  difficulty: Difficulty,
  count: number = 10,
  range: OperandRange = RANGES[difficulty]
): MultiplicationQuestion[] {
  const seen = new Set<string>();
  const questions: MultiplicationQuestion[] = [];
  let attempts = 0;

  while (questions.length < count && attempts < count * 10) {
    attempts++;
    const q = generateMultiplicationQuestion(range, questions.length);
    const key = `${q.a}x${q.b}`;
    if (!seen.has(key)) {
      seen.add(key);
      questions.push(q);
    }
  }

  // Fallback: if not enough unique pairs (e.g., a tight range), allow duplicates.
  while (questions.length < count) {
    questions.push(generateMultiplicationQuestion(range, questions.length));
  }

  return questions;
}
