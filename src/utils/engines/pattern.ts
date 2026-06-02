import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

// ─── Helpers (per-session randomness, like the multiplication generator) ──────

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// ─── Sequence rule generators — each returns 5 terms ──────────────────────────

function arithmetic(stepMin: number, stepMax: number): number[] {
  const step = ri(stepMin, stepMax);
  const start = ri(1, 9);
  return [0, 1, 2, 3, 4].map((i) => start + i * step);
}

function geometric(): number[] {
  const ratio = ri(2, 3);
  const start = ri(2, 4);
  return [0, 1, 2, 3, 4].map((i) => start * ratio ** i);
}

function increasingDiff(): number[] {
  const start = ri(1, 6);
  const d0 = ri(1, 3);
  const terms = [start];
  let cur = start;
  for (let i = 0; i < 4; i++) {
    cur += d0 + i;
    terms.push(cur);
  }
  return terms;
}

function makeTerms(difficulty: Difficulty): number[] {
  if (difficulty === 'beginner') return arithmetic(1, 2);
  if (difficulty === 'easy') return arithmetic(1, 4);
  if (difficulty === 'medium') {
    return Math.random() < 0.5 ? arithmetic(3, 9) : increasingDiff();
  }
  // hard
  const roll = Math.random();
  if (roll < 0.4) return geometric();
  if (roll < 0.7) return increasingDiff();
  return arithmetic(6, 12);
}

function buildChoices(answer: number): string[] {
  const distractors = new Set<number>();
  for (const d of shuffle([1, -1, 2, -2, 3, -3, 4, -4])) {
    const cand = answer + d;
    if (cand !== answer && cand > 0) distractors.add(cand);
    if (distractors.size >= 3) break;
  }
  let extra = answer + 5;
  while (distractors.size < 3) {
    if (extra !== answer && extra > 0) distractors.add(extra);
    extra++;
  }
  return shuffle([answer, ...distractors]).map(String);
}

function makePatternQuestion(difficulty: Difficulty): ExerciseQuestion {
  const terms = makeTerms(difficulty);
  const answer = terms[4];
  const shown = terms.slice(0, 4);
  return {
    id: `pattern_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    displayText: `${shown.join(',  ')},  ?`,
    choices: buildChoices(answer),
    payload: { answer },
  };
}

// ─── Engine ───────────────────────────────────────────────────────────────────

const TIME_LIMITS: Record<Difficulty, number> = { beginner: 14_000, easy: 12_000, medium: 11_000, hard: 10_000 };

/**
 * Pattern Recognition — trains reasoning. Show a number sequence, pick the next term.
 */
export const patternEngine: ExerciseEngine = {
  meta: {
    type: 'pattern',
    title: 'Pattern Finder',
    description: 'Spot the rule and pick the number that comes next.',
    icon: '🧩',
    domain: 'reasoning',
    category: 'logic',
    interaction: 'multiple-choice',
  },

  generate(difficulty, count) {
    return Array.from({ length: count }, () => makePatternQuestion(difficulty));
  },

  generateOne(difficulty) {
    return makePatternQuestion(difficulty);
  },

  timeLimitMs(difficulty) {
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
