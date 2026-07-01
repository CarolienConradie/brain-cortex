import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

const POOL = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

const LENGTH: Record<Difficulty, number> = { beginner: 3, easy: 4, medium: 5, hard: 6 };
const TIME_LIMITS: Record<Difficulty, number> = { beginner: 15_000, easy: 16_000, medium: 18_000, hard: 20_000 };
const STUDY_MS: Record<Difficulty, number> = { beginner: 3_500, easy: 4_000, medium: 5_000, hard: 6_500 };

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function makeNumberMemory(difficulty: Difficulty): ExerciseQuestion {
  const sequence = shuffle(POOL).slice(0, LENGTH[difficulty]);
  // Tiles are the digits to tap back, shuffled.
  const tiles = shuffle([...sequence]);
  return {
    id: `nummem_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    displayText: 'Recall the number sequence',
    choices: tiles,
    payload: { sequence },
  };
}

/** Number Recall — working-memory with digits (sibling to Memory Recall). */
export const numberMemoryEngine: ExerciseEngine = {
  meta: {
    type: 'number-memory',
    title: 'Number Recall',
    description: 'Memorize a sequence of digits, then tap them back in order.',
    icon: '🔢',
    domain: 'memory',
    category: 'memory',
    interaction: 'sequence-recall',
    // Retired in favour of Memory Sequence as the single memory anchor.
    hidden: true,
  },
  generate: (d, count) => Array.from({ length: count }, () => makeNumberMemory(d)),
  generateOne: (d) => makeNumberMemory(d),
  parTimeMs: (d) => TIME_LIMITS[d],
  studyDurationMs: (d) => STUDY_MS[d],
  isCorrect: (q, raw) => raw === ((q.payload?.sequence as string[]) ?? []).join(','),
  correctAnswerLabel: (q) => ((q.payload?.sequence as string[]) ?? []).join(' '),
  formatUserAnswer: (raw) => raw.split(',').join(' '),
};
