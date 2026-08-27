import { LevelProgression } from '../levelSpec';

/**
 * Pattern Finder level progression.
 *
 * The mechanic axis here is rule complexity + distractor count, with a final
 * boss that adds time pressure on top:
 *
 *   L1 small arithmetic only, 3 distractors — the trainer level
 *   L2 wider arithmetic step (mechanic: extraRules)
 *   L3 + increasing-difference rules mixed in
 *   L4 + geometric mixed in; 4 distractors (mechanic: distractors)
 *   L5 every rule allowed; 5 distractors; tighter par (mechanic: timePressure)
 *   L6 BOSS: every rule, 5 distractors, very tight par
 */
export const patternProgression: LevelProgression = {
  exerciseType: 'pattern',
  // Endless-mode extension: par time tightens 250ms per tier (floors at 3s),
  // one extra distractor every 4 tiers up to 9. Boss every 6 tiers.
  extension: {
    parTimeStepMs: 250,
    minParTimeMs: 3_000,
    distractorEvery: 4,
    maxDistractorCount: 9,
    bossEveryTiers: 6,
  },
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        parTimeMs: 14_000,
        distractorCount: 3,
        custom: {
          legacyDifficulty: 'beginner',
          rules: ['arith-small'],
        },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Cadet',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 12_000,
        distractorCount: 3,
        custom: {
          legacyDifficulty: 'easy',
          rules: ['arith-small', 'arith-large', 'alternating'],
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Sleuth',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 11_000,
        distractorCount: 3,
        custom: {
          legacyDifficulty: 'medium',
          rules: ['arith-small', 'arith-large', 'alternating', 'increasing-diff'],
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Logician',
      mechanics: ['extraRules', 'distractors'],
      vector: {
        parTimeMs: 11_000,
        distractorCount: 4,
        custom: {
          legacyDifficulty: 'medium',
          rules: ['arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric'],
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'Cryptanalyst',
      mechanics: ['extraRules', 'distractors', 'timePressure'],
      vector: {
        parTimeMs: 9_000,
        distractorCount: 5,
        custom: {
          legacyDifficulty: 'hard',
          rules: ['arith-small', 'arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric', 'multiply-add', 'squares'],
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 6,
      label: 'Boss: Rule Mirror',
      mechanics: ['extraRules', 'distractors', 'timePressure', 'boss'],
      isBoss: true,
      vector: {
        parTimeMs: 7_000,
        distractorCount: 5,
        custom: {
          legacyDifficulty: 'hard',
          rules: ['arith-small', 'arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric', 'multiply-add', 'squares'],
        },
      },
      // Boss gates the next tier.
      unlock: { bossWinsRequired: 1 },
    },
    {
      level: 7,
      label: 'Sage',
      mechanics: ['extraRules', 'distractors', 'timePressure'],
      vector: {
        parTimeMs: 6_500,
        distractorCount: 5,
        custom: {
          legacyDifficulty: 'hard',
          rules: ['arith-small', 'arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric', 'multiply-add', 'squares'],
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 8,
      label: 'Virtuoso',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        parTimeMs: 6_500,
        // Extra distractor — now 7 tiles to scan instead of 6.
        distractorCount: 6,
        custom: {
          legacyDifficulty: 'hard',
          rules: ['arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric'],
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 9,
      label: 'Prodigy',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        parTimeMs: 6_000,
        distractorCount: 6,
        custom: {
          legacyDifficulty: 'hard',
          rules: ['arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric'],
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 10,
      label: 'Mythic',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        parTimeMs: 5_500,
        distractorCount: 6,
        custom: {
          legacyDifficulty: 'hard',
          rules: ['arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric'],
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.88, minStreak: 3 },
    },
    {
      level: 11,
      label: 'Champion',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        parTimeMs: 5_000,
        distractorCount: 7,
        custom: {
          legacyDifficulty: 'hard',
          rules: ['arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric'],
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 12,
      label: 'Boss: Inversion Run',
      mechanics: ['distractors', 'timePressure', 'boss'],
      isBoss: true,
      vector: {
        parTimeMs: 4_500,
        distractorCount: 7,
        custom: {
          legacyDifficulty: 'hard',
          rules: ['arith-large', 'alternating', 'increasing-diff', 'fibonacci', 'geometric'],
        },
      },
      unlock: {},
    },
  ],
};
