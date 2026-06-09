import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

// Distinct, easily-recognisable symbols for the sequence.
const POOL = ['🍎', '🍌', '🍇', '🍓', '🍊', '🥝', '🍉', '🫐', '🍒', '🥥', '🍍', '🥭'];

const LENGTH: Record<Difficulty, number> = { beginner: 2, easy: 3, medium: 4, hard: 5 };
// Fewer decoy tiles — the ordering itself is the challenge.
const DISTRACTORS: Record<Difficulty, number> = { beginner: 0, easy: 0, medium: 1, hard: 2 };
// Generous recall time (tapping tiles takes a while).
const TIME_LIMITS: Record<Difficulty, number> = { beginner: 15_000, easy: 16_000, medium: 18_000, hard: 20_000 };
// More time to memorize.
const STUDY_MS: Record<Difficulty, number> = { beginner: 3_500, easy: 4_000, medium: 5_000, hard: 6_500 };

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function sample<T>(arr: T[], n: number): T[] {
  return shuffle(arr).slice(0, n);
}

function makeMemoryQuestion(difficulty: Difficulty): ExerciseQuestion {
  const len = LENGTH[difficulty];
  const distractorCount = DISTRACTORS[difficulty];
  const sequence = sample(POOL, len);
  const remaining = POOL.filter((s) => !sequence.includes(s));
  const distractors = sample(remaining, distractorCount);
  const tiles = shuffle([...sequence, ...distractors]);
  return {
    id: `memory_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    displayText: 'Recall the sequence in order',
    choices: tiles,
    payload: { sequence },
  };
}

/**
 * Memory Sequence — trains working memory. Study a sequence of symbols, then
 * tap them back in the correct order.
 */
export const memoryEngine: ExerciseEngine = {
  meta: {
    type: 'memory-sequence',
    title: 'Memory Recall',
    description: 'Memorize a sequence of symbols, then tap them back in order.',
    icon: '🧠',
    domain: 'memory',
    category: 'memory',
    interaction: 'sequence-recall',
  },

  generate(difficulty, count) {
    return Array.from({ length: count }, () => makeMemoryQuestion(difficulty));
  },

  generateOne(difficulty) {
    return makeMemoryQuestion(difficulty);
  },

  timeLimitMs(difficulty) {
    return TIME_LIMITS[difficulty];
  },

  studyDurationMs(difficulty) {
    return STUDY_MS[difficulty];
  },

  isCorrect(question, rawAnswer) {
    const sequence = (question.payload?.sequence as string[]) ?? [];
    return rawAnswer === sequence.join(',');
  },

  correctAnswerLabel(question) {
    const sequence = (question.payload?.sequence as string[]) ?? [];
    return sequence.join(' ');
  },

  formatUserAnswer(rawAnswer) {
    return rawAnswer.split(',').join(' ');
  },
};
