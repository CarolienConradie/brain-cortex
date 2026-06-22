import { LevelProgression } from '../levelSpec';

/**
 * Memory-sequence level progression.
 *
 * Each level introduces a single new mechanic so the difficulty curve is
 * legible to the player and to the engine. The engine reads everything off
 * `vector` — no `legacyDifficulty` fallback here (memory has been migrated
 * fully). `vector.custom.recall` and `vector.custom.pool` are memory-specific
 * knobs that don't fit the generic vector.
 *
 *   L1 baseline
 *   L2 + distractors
 *   L3 + study-time pressure
 *   L4 + extra rule: backward recall
 *   L5 + abstraction (geometric shapes instead of fruits)
 *   L6 + memory load (length + tight study) on top of L5
 *   L7 BOSS: backward + abstract + tightest study, perfect-streak gate
 */
export const memoryProgression: LevelProgression = {
  exerciseType: 'memory-sequence',
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        itemCount: 3,
        distractorCount: 0,
        studyMs: 4_000,
        parTimeMs: 16_000,
        custom: { recall: 'forward', pool: 'fruits' },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Sleuth',
      mechanics: ['distractors'],
      vector: {
        itemCount: 4,
        distractorCount: 1,
        studyMs: 4_000,
        parTimeMs: 17_000,
        custom: { recall: 'forward', pool: 'fruits' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Investigator',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        itemCount: 5,
        distractorCount: 2,
        studyMs: 3_500,
        parTimeMs: 18_000,
        custom: { recall: 'forward', pool: 'fruits' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Reverser',
      mechanics: ['distractors', 'extraRules'],
      vector: {
        itemCount: 5,
        distractorCount: 3,
        studyMs: 3_500,
        parTimeMs: 19_000,
        // Recall the studied sequence in reverse order — a brand-new rule.
        custom: { recall: 'backward', pool: 'fruits' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 5,
      label: 'Abstractor',
      mechanics: ['distractors', 'abstraction'],
      vector: {
        itemCount: 6,
        distractorCount: 3,
        studyMs: 3_000,
        parTimeMs: 20_000,
        // Shapes are harder to subvocalise than fruit names.
        custom: { recall: 'forward', pool: 'shapes' },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 6,
      label: 'Sage',
      mechanics: ['distractors', 'memoryLoad', 'abstraction'],
      vector: {
        itemCount: 7,
        distractorCount: 4,
        studyMs: 2_500,
        parTimeMs: 22_000,
        custom: { recall: 'forward', pool: 'shapes' },
      },
      unlock: {
        minSessions: 4,
        minAccuracy: 0.9,
        minStreak: 3,
      },
    },
    {
      level: 7,
      label: 'Boss: Reverse Mirage',
      mechanics: ['distractors', 'extraRules', 'abstraction', 'boss'],
      isBoss: true,
      vector: {
        itemCount: 6,
        distractorCount: 5,
        studyMs: 2_000,
        parTimeMs: 22_000,
        // Backward + abstract + minimal study — every mechanic at once.
        custom: { recall: 'backward', pool: 'shapes' },
      },
      // Top level — no further unlock criteria.
      unlock: {},
    },
  ],
};
