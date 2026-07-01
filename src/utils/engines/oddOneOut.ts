import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';
import { DifficultyVector } from './levelSpec';

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173, 179, 181, 191, 193, 197, 199];
const FIB = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233];

type RuleId = 'even-odd' | 'multiples' | 'squares' | 'primes' | 'fibonacci';

interface RulePair { match: () => number; odd: () => number; label: string }

function ruleFactory(id: RuleId, max: number): RulePair | null {
  switch (id) {
    case 'even-odd':
      return Math.random() < 0.5
        ? { match: () => ri(1, max / 2) * 2, odd: () => ri(1, max / 2) * 2 - 1, label: 'even numbers' }
        : { match: () => ri(1, max / 2) * 2 - 1, odd: () => ri(1, max / 2) * 2, label: 'odd numbers' };
    case 'multiples': {
      const k = ri(3, 7);
      const ceil = Math.floor(max / k);
      if (ceil < 2) return null;
      return {
        match: () => ri(1, ceil) * k,
        odd: () => { let n = ri(1, max); while (n % k === 0) n = ri(1, max); return n; },
        label: `multiples of ${k}`,
      };
    }
    case 'squares': {
      const sqrtMax = Math.floor(Math.sqrt(max));
      if (sqrtMax < 3) return null;
      const squares = new Set(Array.from({ length: sqrtMax }, (_, i) => (i + 1) ** 2));
      return {
        match: () => ri(1, sqrtMax) ** 2,
        odd: () => { let n = ri(1, max); while (squares.has(n)) n = ri(1, max); return n; },
        label: 'perfect squares',
      };
    }
    case 'primes': {
      const pool = PRIMES.filter((p) => p <= max);
      if (pool.length < 4) return null;
      const primeSet = new Set(pool);
      return {
        match: () => pool[ri(0, pool.length - 1)],
        odd: () => { let n = ri(4, max); while (primeSet.has(n)) n = ri(4, max); return n; },
        label: 'prime numbers',
      };
    }
    case 'fibonacci': {
      const pool = FIB.filter((f) => f <= max);
      if (pool.length < 4) return null;
      const fibSet = new Set(pool);
      return {
        match: () => pool[ri(0, pool.length - 1)],
        odd: () => { let n = ri(1, max); while (fibSet.has(n)) n = ri(1, max); return n; },
        label: 'Fibonacci numbers',
      };
    }
  }
}

function resolveParams(difficulty: Difficulty, vector?: DifficultyVector) {
  const custom = vector?.custom ?? {};
  const maxNumber = (custom.maxNumber as number) ?? (difficulty === 'beginner' ? 20 : difficulty === 'easy' ? 40 : difficulty === 'medium' ? 80 : 120);
  const allowedRules: RuleId[] = (custom.rules as RuleId[]) ?? (difficulty === 'beginner' ? ['even-odd'] : ['even-odd', 'multiples']);
  const totalChoices = (vector?.itemCount as number) ?? 4;
  return { maxNumber, allowedRules, totalChoices };
}

function makeOddOneOut(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const { maxNumber, allowedRules, totalChoices } = resolveParams(difficulty, vector);

  const shuffledRules = shuffle([...allowedRules]);
  let rule: RulePair | null = null;
  for (const id of shuffledRules) {
    rule = ruleFactory(id, maxNumber);
    if (rule) break;
  }
  if (!rule) rule = ruleFactory('even-odd', maxNumber)!;

  const matchCount = totalChoices - 1;
  const set = new Set<number>();
  let attempts = 0;
  while (set.size < matchCount && attempts < 200) { set.add(rule.match()); attempts++; }
  let odd = rule.odd();
  attempts = 0;
  while (set.has(odd) && attempts < 200) { odd = rule.odd(); attempts++; }
  const answer = String(odd);
  const choices = shuffle([...set, odd].map(String));

  return {
    id: `odd_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: "Which number doesn't belong?",
    displayText: "Which number doesn't belong?",
    choices,
    payload: { answer, rule: rule.label },
  };
}

const TIME_LIMITS: Record<Difficulty, number> = { beginner: 14_000, easy: 13_000, medium: 12_000, hard: 11_000 };

export const oddOneOutEngine: ExerciseEngine = {
  meta: {
    type: 'odd-one-out',
    title: 'Odd One Out',
    description: 'Find the number that doesn\'t fit the group.',
    icon: '🦓',
    domain: 'reasoning',
    category: 'logic',
    interaction: 'multiple-choice',
    // Retired in favour of Pattern as the single reasoning anchor.
    hidden: true,
  },
  generate: (d, count, vector) => Array.from({ length: count }, () => makeOddOneOut(d, vector)),
  generateOne: (d, vector) => makeOddOneOut(d, vector),
  parTimeMs: (d, vector) => vector?.parTimeMs ?? TIME_LIMITS[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
