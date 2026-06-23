import { LevelProgression } from '../levelSpec';

export const equationFixProgression: LevelProgression = {
  exerciseType: 'equation-fix',
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        parTimeMs: 14_000,
        custom: { ops: ['+', '−'], range: 9, legacyDifficulty: 'beginner' },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Cadet',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 13_000,
        custom: { ops: ['+', '−', '×'], range: 12, legacyDifficulty: 'easy' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Operator',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 12_000,
        custom: { ops: ['+', '−', '×', '÷'], range: 15, legacyDifficulty: 'medium' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Engineer',
      mechanics: ['timePressure', 'extraRules'],
      vector: {
        parTimeMs: 9_000,
        custom: { ops: ['+', '−', '×', '÷'], range: 20, legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'Algebraist',
      mechanics: ['timePressure', 'extraRules', 'mixedSkills'],
      vector: {
        parTimeMs: 7_000,
        custom: { ops: ['+', '−', '×', '÷'], range: 25, twoStep: true, legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 6,
      label: 'Boss: Speed Solve',
      mechanics: ['boss', 'timePressure', 'extraRules'],
      isBoss: true,
      vector: {
        parTimeMs: 5_000,
        custom: { ops: ['+', '−', '×', '÷'], range: 25, twoStep: true, legacyDifficulty: 'hard' },
      },
      unlock: {},
    },
  ],
};
