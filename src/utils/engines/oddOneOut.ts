import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Pick a rule, generate 3 numbers that obey it + 1 that breaks it (the answer). */
function makeOddOneOut(difficulty: Difficulty): ExerciseQuestion {
  const max = difficulty === 'beginner' ? 20 : difficulty === 'easy' ? 40 : difficulty === 'medium' ? 80 : 120;
  const rules: Array<() => { match: () => number; odd: () => number }> = [
    // even vs odd
    () => ({ match: () => ri(1, max / 2) * 2, odd: () => ri(1, max / 2) * 2 - 1 }),
    // odd vs even
    () => ({ match: () => ri(1, max / 2) * 2 - 1, odd: () => ri(1, max / 2) * 2 }),
    // multiples of a small factor vs not
    (() => {
      const k = ri(3, 5);
      return () => ({
        match: () => ri(1, Math.floor(max / k)) * k,
        odd: () => { let n = ri(1, max); while (n % k === 0) n = ri(1, max); return n; },
      });
    })(),
  ];

  const rule = rules[Math.floor(Math.random() * rules.length)]();
  const set = new Set<number>();
  while (set.size < 3) set.add(rule.match());
  let odd = rule.odd();
  while (set.has(odd)) odd = rule.odd();
  const answer = String(odd);
  const choices = shuffle([...set, odd].map(String));

  return {
    id: `odd_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: "Which number doesn't belong?",
    displayText: "Which number doesn't belong?",
    choices,
    payload: { answer },
  };
}

const TIME_LIMITS: Record<Difficulty, number> = { beginner: 14_000, easy: 13_000, medium: 12_000, hard: 11_000 };

/** Odd One Out — spot the number that breaks the pattern. */
export const oddOneOutEngine: ExerciseEngine = {
  meta: {
    type: 'odd-one-out',
    title: 'Odd One Out',
    description: 'Find the number that doesn’t fit the group.',
    icon: '🦓',
    domain: 'reasoning',
    category: 'logic',
    interaction: 'multiple-choice',
  },
  generate: (d, count) => Array.from({ length: count }, () => makeOddOneOut(d)),
  generateOne: (d) => makeOddOneOut(d),
  timeLimitMs: (d) => TIME_LIMITS[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
