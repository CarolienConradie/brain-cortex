import { LevelProgression } from '../levelSpec';

/**
 * Multiplication level progression.
 *
 * Transitional shape: each level still carries a `legacyDifficulty` under
 * `vector.custom` so the engine (which currently consumes a `Difficulty`
 * string) keeps working unchanged. When the engine migrates to read the
 * vector directly, the legacyDifficulty hint can be dropped and the other
 * vector knobs (parTimeMs, itemCount, etc.) take over.
 */
export const multiplicationProgression: LevelProgression = {
  exerciseType: 'multiplication',
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        // Small operand range; lots of slack on the clock.
        itemCount: 9,
        parTimeMs: 13_000,
        custom: { legacyDifficulty: 'beginner' },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Cadet',
      mechanics: ['extraRules'],
      vector: {
        itemCount: 12,
        parTimeMs: 10_000,
        custom: { legacyDifficulty: 'easy' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Veteran',
      mechanics: ['timePressure'],
      vector: {
        itemCount: 12,
        parTimeMs: 8_000,
        custom: { legacyDifficulty: 'medium' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Master',
      mechanics: ['timePressure'],
      vector: {
        itemCount: 12,
        parTimeMs: 6_000,
        custom: { legacyDifficulty: 'hard' },
      },
      // Top level; no next level to unlock.
      unlock: {},
    },
  ],
};
