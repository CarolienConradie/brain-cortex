import { LevelProgression } from '../levelSpec';

/**
 * Stroop level progression.
 *
 * The mechanic axes are: pool size (more colours), congruent ratio (fewer
 * matches = more interference), and mode (the cognitive flip from "name the
 * ink" to "name the word" to "switch mid-question").
 *
 *   L1 4 colours, 60% congruent, mode 'color' — classic Stroop, gentle.
 *   L2 4 colours, 40% congruent, mode 'color', par tightens.
 *   L3 5 colours, 20% congruent, mode 'color' (mechanic: distractors, timePressure).
 *   L4 5 colours, 10% congruent, mode 'word' — anti-Stroop, the inverse instinct (extraRules).
 *   L5 6 colours, 0%  congruent, mode 'mixed' — prompt switches per question (mixedSkills).
 *   L6 BOSS — same as L5 with the tightest par.
 */
export const stroopProgression: LevelProgression = {
  exerciseType: 'stroop',
  // Endless-mode extension past L12. Par tightens 150ms per tier, floors at
  // 2000ms (near-superhuman reaction time). Boss every 6 tiers.
  extension: {
    parTimeStepMs: 150,
    minParTimeMs: 2_000,
    bossEveryTiers: 6,
  },
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        parTimeMs: 8_000,
        custom: {
          legacyDifficulty: 'beginner',
          colorCount: 4,
          congruentRatio: 0.6,
          mode: 'color',
        },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Cadet',
      mechanics: ['timePressure'],
      vector: {
        parTimeMs: 7_000,
        custom: {
          legacyDifficulty: 'easy',
          colorCount: 4,
          congruentRatio: 0.4,
          mode: 'color',
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Focus',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        parTimeMs: 6_000,
        custom: {
          legacyDifficulty: 'medium',
          colorCount: 5,
          congruentRatio: 0.2,
          mode: 'color',
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Inverter',
      mechanics: ['distractors', 'extraRules'],
      vector: {
        parTimeMs: 6_000,
        custom: {
          legacyDifficulty: 'medium',
          colorCount: 5,
          congruentRatio: 0.1,
          mode: 'word',
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'Switcher',
      mechanics: ['distractors', 'mixedSkills', 'timePressure'],
      vector: {
        parTimeMs: 5_000,
        custom: {
          legacyDifficulty: 'hard',
          colorCount: 6,
          congruentRatio: 0,
          mode: 'mixed',
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 6,
      label: 'Boss: Mirror Maze',
      mechanics: ['distractors', 'mixedSkills', 'timePressure', 'boss'],
      isBoss: true,
      vector: {
        parTimeMs: 4_000,
        custom: {
          legacyDifficulty: 'hard',
          colorCount: 6,
          congruentRatio: 0,
          mode: 'mixed',
        },
      },
      // Boss gates the next tier (sustained mixed-mode under tighter par).
      unlock: { bossWinsRequired: 1 },
    },
    {
      level: 7,
      label: 'Sage',
      mechanics: ['extraRules', 'timePressure'],
      vector: {
        parTimeMs: 5_500,
        custom: {
          legacyDifficulty: 'hard',
          colorCount: 6,
          congruentRatio: 0,
          // Pure anti-Stroop — name the *word*, not the ink. Hard reflex flip.
          mode: 'word',
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 8,
      label: 'Virtuoso',
      mechanics: ['mixedSkills', 'timePressure'],
      vector: {
        parTimeMs: 4_500,
        custom: {
          legacyDifficulty: 'hard',
          colorCount: 6,
          congruentRatio: 0,
          mode: 'mixed',
        },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 9,
      label: 'Prodigy',
      mechanics: ['mixedSkills', 'timePressure'],
      vector: {
        parTimeMs: 4_000,
        custom: {
          legacyDifficulty: 'hard',
          colorCount: 6,
          congruentRatio: 0,
          mode: 'mixed',
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 10,
      label: 'Mythic',
      mechanics: ['mixedSkills', 'timePressure'],
      vector: {
        parTimeMs: 3_500,
        custom: {
          legacyDifficulty: 'hard',
          colorCount: 6,
          congruentRatio: 0,
          mode: 'mixed',
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.88, minStreak: 3 },
    },
    {
      level: 11,
      label: 'Champion',
      mechanics: ['mixedSkills', 'timePressure'],
      vector: {
        parTimeMs: 3_200,
        custom: {
          legacyDifficulty: 'hard',
          colorCount: 6,
          congruentRatio: 0,
          mode: 'mixed',
        },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 12,
      label: 'Boss: Echo Chamber',
      mechanics: ['mixedSkills', 'timePressure', 'boss'],
      isBoss: true,
      vector: {
        parTimeMs: 2_800,
        custom: {
          legacyDifficulty: 'hard',
          colorCount: 6,
          congruentRatio: 0,
          mode: 'mixed',
        },
      },
      unlock: {},
    },
  ],
};
