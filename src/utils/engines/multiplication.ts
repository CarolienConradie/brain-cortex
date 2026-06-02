import { ExerciseQuestion, MultiplicationQuestion } from '../../types';
import { generateQuestions } from '../questionGenerator';
import { TIME_LIMITS_MS } from '../scoringEngine';
import { ExerciseEngine } from './types';

/**
 * Multiplication — trains processing speed via timed mental arithmetic.
 * Wraps the existing questionGenerator + scoringEngine so behaviour is unchanged.
 */
export const multiplicationEngine: ExerciseEngine = {
  meta: {
    type: 'multiplication',
    title: 'Times Tables',
    description: 'Solve multiplication problems against the clock.',
    icon: '✖️',
    domain: 'speed',
    category: 'arithmetic',
    interaction: 'numeric-input',
  },

  generate(difficulty, count) {
    return generateQuestions('multiplication', difficulty, count);
  },

  generateOne(difficulty) {
    return generateQuestions('multiplication', difficulty, 1)[0];
  },

  timeLimitMs(difficulty) {
    return TIME_LIMITS_MS[difficulty];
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
