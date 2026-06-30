import { LevelProgression } from '../levelSpec';

/**
 * Mental Math level progression.
 *
 * The ramp introduces one new operation, then one new mechanic at a time so
 * the player always has something to figure out — never two new things at
 * once. The boss round is a two-op gauntlet with a punishing par time.
 *
 *   L1: + only, very small numbers — short, confidence-building.
 *   L2: + and − together.
 *   L3: + − × — single op, small numbers.
 *   L4: + − × ÷ — single op, integer division only.
 *   L5: two-op expressions, order of operations starts to matter.
 *   L6 (Boss): two-op, wider numbers, ~3.5s par time.
 */
export const mentalMathProgression: LevelProgression = {
  exerciseType: 'mental-math',
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        parTimeMs: 12_000,
        custom: {
          legacyDifficulty: 'beginner',
          ops: ['+'],
          opCount: 1,
          smallMin: 1,
          smallMax: 5,
          largeMin: 1,
          largeMax: 10,
          allowNegative: false,
        },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Cadet',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 10_000,
        custom: {
          legacyDifficulty: 'easy',
          ops: ['+', '-'],
          opCount: 1,
          smallMin: 1,
          smallMax: 8,
          largeMin: 2,
          largeMax: 15,
          allowNegative: false,
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Veteran',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 8_500,
        custom: {
          legacyDifficulty: 'easy',
          ops: ['+', '-', '×'],
          opCount: 1,
          smallMin: 2,
          smallMax: 9,
          largeMin: 3,
          largeMax: 20,
          allowNegative: false,
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Master',
      mechanics: ['extraRules', 'timePressure'],
      vector: {
        parTimeMs: 7_000,
        custom: {
          legacyDifficulty: 'medium',
          ops: ['+', '-', '×', '÷'],
          opCount: 1,
          smallMin: 2,
          smallMax: 9,
          largeMin: 5,
          largeMax: 30,
          allowNegative: false,
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'Grandmaster',
      mechanics: ['mixedSkills', 'timePressure'],
      vector: {
        parTimeMs: 6_000,
        custom: {
          legacyDifficulty: 'hard',
          ops: ['+', '-', '×', '÷'],
          opCount: 2,
          smallMin: 2,
          smallMax: 9,
          largeMin: 3,
          largeMax: 20,
          allowNegative: false,
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 6,
      label: 'Boss: Two-Step Sprint',
      mechanics: ['mixedSkills', 'timePressure', 'boss'],
      isBoss: true,
      vector: {
        parTimeMs: 3_500,
        custom: {
          legacyDifficulty: 'hard',
          ops: ['+', '-', '×', '÷'],
          opCount: 2,
          smallMin: 2,
          smallMax: 12,
          largeMin: 5,
          largeMax: 25,
          allowNegative: false,
        },
      },
      unlock: {},
    },
  ],
};
