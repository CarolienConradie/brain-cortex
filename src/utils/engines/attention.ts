import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

const SYMBOLS = ['🔵', '🔴', '🟢', '🟡', '🟣', '🟠', '⭐', '❤️'];

const ROW_LEN: Record<Difficulty, number> = { beginner: 4, easy: 6, medium: 9, hard: 12 };
const KINDS: Record<Difficulty, number> = { beginner: 2, easy: 2, medium: 3, hard: 4 };
const TIME_LIMITS: Record<Difficulty, number> = { beginner: 11_000, easy: 10_000, medium: 9_000, hard: 8_000 };

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function numberChoices(answer: number, max: number): string[] {
  const set = new Set<number>([answer]);
  for (const d of shuffle([1, -1, 2, -2, 3, -3])) {
    const c = answer + d;
    if (c >= 0 && c <= max) set.add(c);
    if (set.size >= 4) break;
  }
  let extra = 0;
  while (set.size < 4 && extra <= max) {
    if (!set.has(extra)) set.add(extra);
    extra++;
  }
  return shuffle([...set]).map(String);
}

function makeAttentionQuestion(difficulty: Difficulty): ExerciseQuestion {
  const n = ROW_LEN[difficulty];
  const palette = shuffle(SYMBOLS).slice(0, KINDS[difficulty]);
  const target = palette[0];
  const others = palette.slice(1);

  const k = ri(1, Math.max(1, n - 1));
  const row: string[] = [];
  for (let i = 0; i < k; i++) row.push(target);
  while (row.length < n) row.push(others[Math.floor(Math.random() * others.length)]);

  return {
    id: `attn_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: `How many ${target} do you see?`,
    displayText: shuffle(row).join(' '),
    choices: numberChoices(k, n),
    payload: { answer: k },
  };
}

/**
 * Focus Count — trains sustained attention. Count how many target symbols
 * appear in a cluttered row of distractors.
 */
export const attentionEngine: ExerciseEngine = {
  meta: {
    type: 'focus-count',
    title: 'Focus Count',
    description: 'Count the target symbols hidden among distractors.',
    icon: '🎯',
    domain: 'attention',
    category: 'focus',
    interaction: 'multiple-choice',
    // Retired in favour of Stroop as the single attention anchor.
    hidden: true,
  },

  generate(difficulty, count) {
    return Array.from({ length: count }, () => makeAttentionQuestion(difficulty));
  },

  generateOne(difficulty) {
    return makeAttentionQuestion(difficulty);
  },

  parTimeMs(difficulty) {
    return TIME_LIMITS[difficulty];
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
