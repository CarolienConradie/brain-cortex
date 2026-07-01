import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

const SYMBOLS = ['🔵', '🔴', '🟢', '🟡', '🟣', '🟠', '⭐', '❤️', '🔶', '⬛'];

const ROW_LEN: Record<Difficulty, number> = { beginner: 6, easy: 9, medium: 12, hard: 16 };
const TIME_LIMITS: Record<Difficulty, number> = { beginner: 12_000, easy: 11_000, medium: 10_000, hard: 9_000 };

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** A row where exactly one symbol appears once; everything else repeats. */
function makeOddSymbol(difficulty: Difficulty): ExerciseQuestion {
  const n = ROW_LEN[difficulty];
  const palette = shuffle(SYMBOLS);
  const unique = palette[0];
  const fillers = palette.slice(1, 1 + (difficulty === 'beginner' ? 1 : difficulty === 'easy' ? 2 : 3));

  const row: string[] = [unique];
  while (row.length < n) row.push(fillers[ri(0, fillers.length - 1)]);

  // Distractor choices: the unique + a few fillers actually present.
  const choices = shuffle([unique, ...fillers]).slice(0, 4);
  if (!choices.includes(unique)) choices[0] = unique;

  return {
    id: `oddsym_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'Which symbol appears only once?',
    displayText: shuffle(row).join(' '),
    choices: shuffle(choices),
    payload: { answer: unique },
  };
}

/** Odd Symbol — sustained attention: find the symbol that appears exactly once. */
export const oddSymbolEngine: ExerciseEngine = {
  meta: {
    type: 'odd-symbol',
    title: 'Odd Symbol',
    description: 'Find the symbol that appears only once in the row.',
    icon: '🔎',
    domain: 'attention',
    category: 'focus',
    interaction: 'multiple-choice',
    // Retired in favour of Stroop as the single attention anchor.
    hidden: true,
  },
  generate: (d, count) => Array.from({ length: count }, () => makeOddSymbol(d)),
  generateOne: (d) => makeOddSymbol(d),
  parTimeMs: (d) => TIME_LIMITS[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
