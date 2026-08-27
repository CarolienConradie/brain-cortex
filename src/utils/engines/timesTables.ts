import { Difficulty, ExerciseQuestion } from '../../types';
import {
  FactKey,
  MAX_TABLE,
  allFacts,
  currentFactStats,
  factsForTables,
  parseFactKey,
  selectNextFact,
} from '../factMastery';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

/**
 * Times Tables — drills the 1…12 multiplication facts to the point of recall.
 *
 * Unlike the retired `multiplication` engine, which sampled operands from a
 * numeric range, this one picks each question from the player's own per-fact
 * mastery record (see utils/factMastery). Weak and unseen facts come up more
 * often, mastered ones resurface for review, and the 12 × 12 grid on the
 * Times Tables screen shows exactly where the gaps are.
 *
 * Levels widen the set of tables in play via `vector.custom.tables`.
 */

/** Facts asked earlier in this session, so we don't repeat one immediately. */
const recentInSession: FactKey[] = [];
const NO_REPEAT_WINDOW = 6;

function resolveTables(vector: DifficultyVector | undefined): number[] {
  const custom = vector?.custom?.tables;
  if (Array.isArray(custom) && custom.length > 0 && custom.every((t) => typeof t === 'number')) {
    return custom as number[];
  }
  // No vector (workout, mistake replay) — the whole grid is fair game.
  return Array.from({ length: MAX_TABLE }, (_, i) => i + 1);
}

const PAR_TIMES: Record<Difficulty, number> = {
  beginner: 9_000, easy: 8_000, medium: 6_500, hard: 5_000,
};

function makeQuestion(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const tables = resolveTables(vector);
  const candidates = tables.length >= MAX_TABLE ? allFacts() : factsForTables(tables);
  const key = selectNextFact(candidates, currentFactStats(), { exclude: recentInSession });

  recentInSession.push(key);
  if (recentInSession.length > NO_REPEAT_WINDOW) recentInSession.shift();

  const { a, b } = parseFactKey(key);
  // Facts are stored unordered, but showing them in a fixed orientation would
  // train "3 × 7" without ever training "7 × 3". Flip at random.
  const [left, right] = Math.random() < 0.5 ? [a, b] : [b, a];

  return {
    id: `tt_${key}_${Date.now()}`,
    prompt: 'What is',
    displayText: `${left} × ${right}`,
    // factKey lets the game screen record the result against this exact fact.
    payload: { answer: a * b, factKey: key },
  };
}

export const timesTablesEngine: ExerciseEngine = {
  meta: {
    type: 'times-tables',
    title: 'Times Tables',
    description: 'Master every fact from 1 × 1 to 12 × 12 — tracked fact by fact.',
    icon: '✖️',
    domain: 'speed',
    category: 'arithmetic',
    interaction: 'numeric-input',
  },

  generate(difficulty, count, vector) {
    return Array.from({ length: count }, () => makeQuestion(difficulty, vector));
  },

  generateOne(difficulty, vector) {
    return makeQuestion(difficulty, vector);
  },

  parTimeMs(difficulty, vector) {
    return vector?.parTimeMs ?? PAR_TIMES[difficulty];
  },

  isCorrect(question, rawAnswer) {
    const parsed = parseInt(rawAnswer, 10);
    return !Number.isNaN(parsed) && parsed === Number(question.payload?.answer);
  },

  correctAnswerLabel(question) {
    return String(question.payload?.answer ?? '');
  },

  formatUserAnswer(rawAnswer) {
    return rawAnswer.trim();
  },
};

/** Test helper — clears the in-session no-repeat window. */
export function __resetTimesTablesSession(): void {
  recentInSession.length = 0;
}
