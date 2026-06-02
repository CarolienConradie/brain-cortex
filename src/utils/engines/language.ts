import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

// Word → closest-in-meaning answer, by difficulty tier.
const BANK: Record<Difficulty, { word: string; match: string }[]> = {
  beginner: [
    { word: 'BIG', match: 'large' },
    { word: 'HOT', match: 'warm' },
    { word: 'SAD', match: 'unhappy' },
    { word: 'FAST', match: 'quick' },
    { word: 'SMALL', match: 'tiny' },
    { word: 'HAPPY', match: 'glad' },
  ],
  easy: [
    { word: 'BIG', match: 'large' },
    { word: 'HAPPY', match: 'glad' },
    { word: 'FAST', match: 'quick' },
    { word: 'COLD', match: 'chilly' },
    { word: 'SMART', match: 'clever' },
    { word: 'ANGRY', match: 'mad' },
    { word: 'TIRED', match: 'sleepy' },
    { word: 'SMALL', match: 'tiny' },
  ],
  medium: [
    { word: 'BRAVE', match: 'bold' },
    { word: 'CALM', match: 'serene' },
    { word: 'RICH', match: 'wealthy' },
    { word: 'HONEST', match: 'truthful' },
    { word: 'STRANGE', match: 'odd' },
    { word: 'EAGER', match: 'keen' },
    { word: 'FRAGILE', match: 'delicate' },
    { word: 'ANCIENT', match: 'old' },
  ],
  hard: [
    { word: 'CANDID', match: 'frank' },
    { word: 'LUCID', match: 'clear' },
    { word: 'METICULOUS', match: 'careful' },
    { word: 'AMPLE', match: 'plentiful' },
    { word: 'NIMBLE', match: 'agile' },
    { word: 'SCARCE', match: 'rare' },
    { word: 'STUBBORN', match: 'obstinate' },
    { word: 'VIVID', match: 'bright' },
  ],
};

const DISTRACTORS = [
  'heavy', 'silent', 'bitter', 'round', 'frozen', 'hollow', 'gentle', 'narrow',
  'steep', 'plain', 'sour', 'dim', 'rough', 'stale', 'crisp', 'blunt', 'damp',
  'loud', 'empty', 'sharp', 'wide', 'tame', 'humble', 'distant',
];

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function makeWordQuestion(difficulty: Difficulty): ExerciseQuestion {
  const entry = BANK[difficulty][Math.floor(Math.random() * BANK[difficulty].length)];
  const distractors = shuffle(DISTRACTORS.filter((w) => w !== entry.match)).slice(0, 3);
  return {
    id: `word_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'Closest in meaning to',
    displayText: entry.word,
    choices: shuffle([entry.match, ...distractors]),
    payload: { answer: entry.match },
  };
}

/**
 * Word Match — trains language / verbal fluency. Pick the word closest in
 * meaning to the prompt word.
 */
export const languageEngine: ExerciseEngine = {
  meta: {
    type: 'word-match',
    title: 'Word Match',
    description: 'Choose the word closest in meaning to the one shown.',
    icon: '🔤',
    domain: 'language',
    category: 'learning',
    interaction: 'multiple-choice',
  },

  generate(difficulty, count) {
    return Array.from({ length: count }, () => makeWordQuestion(difficulty));
  },

  generateOne(difficulty) {
    return makeWordQuestion(difficulty);
  },

  timeLimitMs() {
    return 12_000;
  },

  isCorrect(question, rawAnswer) {
    return rawAnswer === String(question.payload?.answer);
  },

  correctAnswerLabel(question) {
    return String(question.payload?.answer ?? '');
  },

  formatUserAnswer(rawAnswer) {
    return rawAnswer;
  },
};
