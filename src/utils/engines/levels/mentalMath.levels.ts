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
  // Endless-mode extension past L12. Each procedural tier shaves 150ms off
  // par time (floored at 2500ms — beyond that, 3-op math is genuinely
  // superhuman), keeps `allowNegative: true` on, and marks every 6th tier a
  // boss.
  extension: {
    parTimeStepMs: 150,
    minParTimeMs: 2_500,
    bossEveryTiers: 6,
    customOverrides: { allowNegative: true },
  },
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
          // Heavy bias toward word problems on L1 — they're the friendliest
          // way for someone new to ease into "this is just counting" rather
          // than abstract `5 + 3 = ?`.
          formats: ['word', 'solve'],
          formatWeights: [3, 2],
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
          // Introduce subtraction + the first format twist: missing operator.
          formats: ['solve', 'word', 'missingOp'],
          formatWeights: [3, 2, 2],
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
          // Add multiplication + the "compare" format. Word problems fade as
          // the player gets confident — they were scaffolding.
          formats: ['solve', 'missingOp', 'compare'],
          formatWeights: [3, 2, 2],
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
          // All four ops + all single-op formats in a balanced mix.
          formats: ['solve', 'missingOp', 'compare'],
          formatWeights: [3, 3, 2],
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
          // opCount: 2 forces `solve` only — chained expressions are where the
          // real challenge lives at this tier (no extra format gimmicks).
          formats: ['solve'],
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
          formats: ['solve'],
        },
      },
      // Boss rounds gate the *next tier*, not the end of the ladder. Once you
      // pass the boss you unlock a fresh climb with chained 3-op work.
      unlock: { bossWinsRequired: 1 },
    },
    {
      level: 7,
      label: 'Adept',
      mechanics: ['timePressure'],
      vector: {
        parTimeMs: 5_500,
        custom: {
          legacyDifficulty: 'hard',
          ops: ['+', '-', '×', '÷'],
          opCount: 2,
          smallMin: 2,
          smallMax: 11,
          largeMin: 4,
          largeMax: 25,
          allowNegative: false,
          formats: ['solve'],
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 8,
      label: 'Sage',
      mechanics: ['extraRules', 'mixedSkills'],
      vector: {
        parTimeMs: 8_000,
        custom: {
          legacyDifficulty: 'hard',
          ops: ['+', '-', '×', '÷'],
          // First taste of three-operator chains — generous par to let the
          // player learn to scan the whole expression for × / ÷ first.
          opCount: 3,
          smallMin: 2,
          smallMax: 8,
          largeMin: 3,
          largeMax: 15,
          allowNegative: false,
          formats: ['solve'],
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 9,
      label: 'Virtuoso',
      mechanics: ['timePressure'],
      vector: {
        parTimeMs: 7_000,
        custom: {
          legacyDifficulty: 'hard',
          ops: ['+', '-', '×', '÷'],
          opCount: 3,
          smallMin: 2,
          smallMax: 9,
          largeMin: 4,
          largeMax: 18,
          allowNegative: false,
          formats: ['solve'],
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 10,
      label: 'Prodigy',
      mechanics: ['timePressure', 'extraRules'],
      vector: {
        parTimeMs: 6_000,
        custom: {
          legacyDifficulty: 'hard',
          ops: ['+', '-', '×', '÷'],
          opCount: 3,
          smallMin: 2,
          smallMax: 10,
          largeMin: 5,
          largeMax: 22,
          // Negatives become legal — subtraction can dip below zero. Adds a
          // wrinkle: the answer might be negative.
          allowNegative: true,
          formats: ['solve'],
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.88, minStreak: 3 },
    },
    {
      level: 11,
      label: 'Mythic',
      mechanics: ['timePressure'],
      vector: {
        parTimeMs: 5_000,
        custom: {
          legacyDifficulty: 'hard',
          ops: ['+', '-', '×', '÷'],
          opCount: 3,
          smallMin: 2,
          smallMax: 12,
          largeMin: 5,
          largeMax: 25,
          allowNegative: true,
          formats: ['solve'],
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 12,
      label: 'Boss: Final Trial',
      mechanics: ['mixedSkills', 'timePressure', 'boss'],
      isBoss: true,
      vector: {
        parTimeMs: 4_000,
        custom: {
          legacyDifficulty: 'hard',
          ops: ['+', '-', '×', '÷'],
          opCount: 3,
          smallMin: 2,
          smallMax: 12,
          largeMin: 6,
          largeMax: 28,
          allowNegative: true,
          formats: ['solve'],
        },
      },
      unlock: {},
    },
  ],
};
