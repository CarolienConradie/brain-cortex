import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

const WORD_POOL = [
  'apple', 'river', 'chair', 'dream', 'flame', 'ghost', 'honey', 'ivory',
  'jewel', 'knife', 'lemon', 'magic', 'ocean', 'pearl', 'queen', 'robin',
  'stone', 'tiger', 'cloud', 'bread', 'coral', 'eagle', 'frost', 'grape',
  'heart', 'kite', 'lunar', 'maple', 'noble', 'olive', 'prism', 'quilt',
  'raven', 'storm', 'tulip', 'vivid', 'wheat', 'yacht', 'zebra', 'bloom',
  'canoe', 'daisy', 'ember', 'flute', 'globe', 'haste', 'igloo', 'joker',
  'karma', 'lodge', 'mango', 'nerve', 'oasis', 'plume', 'reign', 'spice',
  'torch', 'unity', 'valve', 'waltz', 'amber', 'badge', 'cliff', 'delta',
];

const LIST_LENGTH: Record<Difficulty, number> = { beginner: 3, easy: 4, medium: 5, hard: 7 };
const DISTRACTOR_COUNT: Record<Difficulty, number> = { beginner: 2, easy: 3, medium: 4, hard: 5 };
const STUDY_MS: Record<Difficulty, number> = { beginner: 5_000, easy: 6_000, medium: 7_000, hard: 8_000 };
const PAR_TIMES: Record<Difficulty, number> = { beginner: 20_000, easy: 22_000, medium: 25_000, hard: 30_000 };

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

function makeWordListQuestion(difficulty: Difficulty): ExerciseQuestion {
  const len = LIST_LENGTH[difficulty];
  const dCount = DISTRACTOR_COUNT[difficulty];
  const words = sample(WORD_POOL, len + dCount);
  const targetWords = words.slice(0, len);
  const distractors = words.slice(len);
  const tiles = shuffle([...targetWords, ...distractors]);

  return {
    id: `wlr_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    displayText: targetWords.join('   '),
    prompt: 'Select all words you saw',
    choices: tiles,
    payload: { sequence: targetWords },
  };
}

export const wordListRecallEngine: ExerciseEngine = {
  meta: {
    type: 'word-list-recall',
    title: 'Word Recall',
    description: 'Memorize a list of words, then pick them from a mixed set.',
    icon: '📝',
    domain: 'memory',
    category: 'memory',
    interaction: 'sequence-recall',
    // Retired in favour of Memory Sequence as the single memory anchor.
    hidden: true,
  },

  generate(difficulty, count) {
    return Array.from({ length: count }, () => makeWordListQuestion(difficulty));
  },

  generateOne(difficulty) {
    return makeWordListQuestion(difficulty);
  },

  parTimeMs(d) {
    return PAR_TIMES[d];
  },

  studyDurationMs(d) {
    return STUDY_MS[d];
  },

  isCorrect(question, rawAnswer) {
    const expected = (question.payload?.sequence as string[]) ?? [];
    const picked = rawAnswer.split(',').filter(Boolean);
    if (picked.length !== expected.length) return false;
    return expected.every((w) => picked.includes(w));
  },

  correctAnswerLabel(question) {
    return ((question.payload?.sequence as string[]) ?? []).join(', ');
  },

  formatUserAnswer(rawAnswer) {
    return rawAnswer.split(',').filter(Boolean).join(', ');
  },
};
