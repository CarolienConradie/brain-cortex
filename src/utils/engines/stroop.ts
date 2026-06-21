import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

const COLORS = ['RED', 'BLUE', 'GREEN', 'YELLOW', 'PURPLE', 'ORANGE'] as const;

const CONGRUENT_RATIO: Record<Difficulty, number> = {
  beginner: 0.6,
  easy: 0.4,
  medium: 0.2,
  hard: 0.1,
};

const PAR_TIMES: Record<Difficulty, number> = {
  beginner: 8_000,
  easy: 6_000,
  medium: 5_000,
  hard: 4_000,
};

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeStroopQuestion(difficulty: Difficulty): ExerciseQuestion {
  const congruent = Math.random() < CONGRUENT_RATIO[difficulty];
  const inkColor = pick(COLORS);
  let wordText: string;
  if (congruent) {
    wordText = inkColor;
  } else {
    const others = COLORS.filter((c) => c !== inkColor);
    wordText = pick(others);
  }

  const choices = shuffle([...COLORS]).slice(0, 4);
  if (!choices.includes(inkColor)) {
    choices[Math.floor(Math.random() * choices.length)] = inkColor;
  }

  return {
    id: `stroop_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'What COLOR is the text?',
    displayText: wordText,
    choices: shuffle(choices),
    payload: { answer: inkColor, inkColor, wordText },
  };
}

export const stroopEngine: ExerciseEngine = {
  meta: {
    type: 'stroop',
    title: 'Stroop Test',
    description: 'Name the ink colour, not the word itself.',
    icon: '🎨',
    domain: 'attention',
    category: 'focus',
    interaction: 'multiple-choice',
  },
  generate: (d, count) => Array.from({ length: count }, () => makeStroopQuestion(d)),
  generateOne: (d) => makeStroopQuestion(d),
  parTimeMs: (d) => PAR_TIMES[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer ?? ''),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
