import { LevelProgression } from '../levelSpec';

export const oddOneOutProgression: LevelProgression = {
  exerciseType: 'odd-one-out',
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        itemCount: 4,
        parTimeMs: 14_000,
        custom: { maxNumber: 20, rules: ['even-odd'], legacyDifficulty: 'beginner' },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Cadet',
      mechanics: ['extraRules'],
      vector: {
        itemCount: 4,
        parTimeMs: 13_000,
        custom: { maxNumber: 40, rules: ['even-odd', 'multiples'], legacyDifficulty: 'easy' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Sleuth',
      mechanics: ['distractors', 'extraRules'],
      vector: {
        itemCount: 5,
        distractorCount: 1,
        parTimeMs: 12_000,
        custom: { maxNumber: 60, rules: ['even-odd', 'multiples', 'squares'], legacyDifficulty: 'medium' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Analyst',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        itemCount: 6,
        distractorCount: 2,
        parTimeMs: 10_000,
        custom: { maxNumber: 100, rules: ['even-odd', 'multiples', 'squares', 'primes'], legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'Logician',
      mechanics: ['distractors', 'timePressure', 'extraRules'],
      vector: {
        itemCount: 6,
        distractorCount: 2,
        parTimeMs: 8_000,
        custom: { maxNumber: 150, rules: ['even-odd', 'multiples', 'squares', 'primes', 'fibonacci'], legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 6,
      label: 'Boss: Rule Breaker',
      mechanics: ['boss', 'distractors', 'timePressure', 'extraRules'],
      isBoss: true,
      vector: {
        itemCount: 7,
        distractorCount: 3,
        parTimeMs: 6_000,
        custom: { maxNumber: 200, rules: ['even-odd', 'multiples', 'squares', 'primes', 'fibonacci'], legacyDifficulty: 'hard' },
      },
      unlock: {},
    },
  ],
};
