import { LevelProgression } from '../levelSpec';

export const analogiesProgression: LevelProgression = {
  exerciseType: 'analogies',
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: ['hint'],
      vector: {
        hintLevel: 2,
        distractorCount: 3,
        parTimeMs: 15_000,
        custom: { pool: 'beginner', legacyDifficulty: 'beginner' },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Reader',
      mechanics: ['hint'],
      vector: {
        hintLevel: 1,
        distractorCount: 3,
        parTimeMs: 12_000,
        custom: { pool: 'easy', legacyDifficulty: 'easy' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Thinker',
      mechanics: ['distractors'],
      vector: {
        hintLevel: 0,
        distractorCount: 4,
        parTimeMs: 10_000,
        custom: { pool: 'medium', legacyDifficulty: 'medium' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, noHintCompletions: 2 },
    },
    {
      level: 4,
      label: 'Scholar',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        hintLevel: 0,
        distractorCount: 5,
        parTimeMs: 8_000,
        custom: { pool: 'hard', legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'Philosopher',
      mechanics: ['distractors', 'timePressure', 'abstraction'],
      vector: {
        hintLevel: 0,
        distractorCount: 5,
        parTimeMs: 6_000,
        custom: { pool: 'hard', closeDistractors: true, legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 6,
      label: 'Boss: Wordsmith',
      mechanics: ['boss', 'distractors', 'timePressure', 'abstraction'],
      isBoss: true,
      vector: {
        hintLevel: 0,
        distractorCount: 5,
        parTimeMs: 5_000,
        custom: { pool: 'hard', closeDistractors: true, legacyDifficulty: 'hard' },
      },
      unlock: {},
    },
  ],
};
