import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

const BANK: Record<Difficulty, { word: string; hint: string }[]> = {
  beginner: [
    { word: 'CAT', hint: 'a furry pet' },
    { word: 'SUN', hint: 'it lights the day' },
    { word: 'DOG', hint: "man's best friend" },
    { word: 'HAT', hint: 'you wear it on your head' },
    { word: 'CUP', hint: 'you drink from it' },
    { word: 'BED', hint: 'you sleep in it' },
  ],
  easy: [
    { word: 'BIRD', hint: 'it can fly' },
    { word: 'FISH', hint: 'it swims' },
    { word: 'TREE', hint: 'it has leaves' },
    { word: 'STAR', hint: 'it shines at night' },
    { word: 'BOOK', hint: 'you read it' },
    { word: 'RAIN', hint: 'it falls from clouds' },
  ],
  medium: [
    { word: 'PLANET', hint: 'Earth is one' },
    { word: 'GARDEN', hint: 'where flowers grow' },
    { word: 'ORANGE', hint: 'a citrus fruit' },
    { word: 'WINDOW', hint: 'you look through it' },
    { word: 'PENCIL', hint: 'you write with it' },
    { word: 'BRIDGE', hint: 'it crosses a river' },
  ],
  hard: [
    { word: 'JOURNEY', hint: 'a long trip' },
    { word: 'LIBRARY', hint: 'where books live' },
    { word: 'DIAMOND', hint: 'a precious gem' },
    { word: 'VOLCANO', hint: 'it erupts lava' },
    { word: 'HARMONY', hint: 'musical agreement' },
    { word: 'GRAVITY', hint: 'it pulls things down' },
  ],
};

const TIME_LIMITS: Record<Difficulty, number> = { beginner: 18_000, easy: 20_000, medium: 24_000, hard: 28_000 };

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function makeSpelling(difficulty: Difficulty): ExerciseQuestion {
  const entry = BANK[difficulty][Math.floor(Math.random() * BANK[difficulty].length)];
  const sequence = entry.word.split('');
  let tiles = shuffle(sequence);
  // Avoid handing them the word already in order.
  if (sequence.length > 2 && tiles.join('') === sequence.join('')) tiles = shuffle(sequence);
  return {
    id: `spell_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: `Spell it: ${entry.hint}`,
    displayText: `Spell it: ${entry.hint}`,
    choices: tiles,
    payload: { sequence },
  };
}

/**
 * Spelling — language: spell the word from a hint by tapping scrambled letters.
 * No `studyDurationMs` → the game screen skips the study phase (so the answer
 * is never shown), going straight to the tap-the-tiles recall.
 */
export const spellingEngine: ExerciseEngine = {
  meta: {
    type: 'spelling',
    title: 'Spelling Bee',
    description: 'Tap the scrambled letters to spell the word from the hint.',
    icon: '🐝',
    domain: 'language',
    category: 'learning',
    interaction: 'sequence-recall',
  },
  generate: (d, count) => Array.from({ length: count }, () => makeSpelling(d)),
  generateOne: (d) => makeSpelling(d),
  timeLimitMs: (d) => TIME_LIMITS[d],
  isCorrect: (q, raw) => raw === ((q.payload?.sequence as string[]) ?? []).join(','),
  correctAnswerLabel: (q) => ((q.payload?.sequence as string[]) ?? []).join(''),
  formatUserAnswer: (raw) => raw.split(',').join(''),
};
