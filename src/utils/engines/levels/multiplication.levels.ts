import { LevelProgression } from '../levelSpec';

/**
 * Multiplication level progression.
 *
 * The engine now reads operand ranges and par time from each level's
 * `vector` directly. `legacyDifficulty` is still carried so callers that
 * haven't moved off the Difficulty string (in-session CAT step, the
 * mistake-replay flow) keep working — but generation honours the vector.
 *
 * The ladder intentionally extends past the legacy `hard` ceiling:
 *   - L1–L4 mirror the old beginner→hard difficulties (same ranges).
 *   - L5 "Grandmaster" goes wider and tighter than `hard` ever did.
 *   - L6 "Boss: Lightning Round" is the same wide range but with a
 *     punishing par time AND a stricter unlock bar (perfect-streak boss
 *     wins). Marked `isBoss: true` so the store can credit boss wins.
 */
export const multiplicationProgression: LevelProgression = {
  exerciseType: 'multiplication',
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        parTimeMs: 13_000,
        custom: {
          legacyDifficulty: 'beginner',
          aRange: { min: 2, max: 3 },
          bRange: { min: 2, max: 5 },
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
          aRange: { min: 2, max: 5 },
          bRange: { min: 2, max: 10 },
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Veteran',
      mechanics: ['timePressure'],
      vector: {
        parTimeMs: 8_000,
        custom: {
          legacyDifficulty: 'medium',
          aRange: { min: 3, max: 9 },
          bRange: { min: 3, max: 12 },
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Master',
      mechanics: ['timePressure'],
      vector: {
        parTimeMs: 6_000,
        custom: {
          legacyDifficulty: 'hard',
          aRange: { min: 7, max: 15 },
          bRange: { min: 7, max: 15 },
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'Grandmaster',
      mechanics: ['timePressure', 'extraRules'],
      vector: {
        parTimeMs: 5_000,
        custom: {
          legacyDifficulty: 'hard',
          aRange: { min: 9, max: 19 },
          bRange: { min: 9, max: 19 },
        },
      },
      unlock: {
        minSessions: 4,
        minAccuracy: 0.9,
        minStreak: 3,
      },
    },
    {
      level: 6,
      label: 'Boss: Lightning Round',
      mechanics: ['timePressure', 'boss'],
      isBoss: true,
      vector: {
        parTimeMs: 4_000,
        custom: {
          legacyDifficulty: 'hard',
          aRange: { min: 9, max: 19 },
          bRange: { min: 9, max: 19 },
        },
      },
      // Top level — no further unlock criteria.
      unlock: {},
    },
  ],
};
