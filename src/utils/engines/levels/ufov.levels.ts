import { LevelProgression } from '../levelSpec';

/**
 * Useful Field of View progression.
 *
 * The ladder follows the three UFOV subtests in the order the literature
 * establishes them:
 *
 *   L1–L2   central identification alone — pure processing speed
 *   L3–L4   + a peripheral target to localise — divided attention
 *   L5–L7   + a field of distractors — selective attention
 *
 * `studyMs` is the stimulus exposure, and it is the main difficulty knob. It
 * is also one of the values the in-session staircase interpolates, so the app
 * converges on each player's own perceptual threshold rather than on a number
 * someone picked. Exposures below ~60 ms are refused by the engine: past that
 * the display may not survive a render pass and the task stops measuring
 * anything real.
 *
 * Eccentricity is how far out the peripheral target sits, as a fraction of the
 * display radius. Pushing it outward is what actually widens the useful field
 * — the trained outcome ACTIVE measured.
 */
export const ufovProgression: LevelProgression = {
  exerciseType: 'ufov',
  levels: [
    {
      level: 1,
      label: 'Glance',
      mechanics: [],
      vector: {
        studyMs: 500,
        parTimeMs: 9_000,
        distractorCount: 0,
        custom: { legacyDifficulty: 'beginner', peripheral: false },
      },
      unlock: { minSessions: 2, minAccuracy: 0.85 },
    },
    {
      level: 2,
      label: 'Snapshot',
      mechanics: ['timePressure'],
      vector: {
        studyMs: 320,
        parTimeMs: 8_000,
        distractorCount: 0,
        custom: { legacyDifficulty: 'beginner', peripheral: false },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Corner of the Eye',
      mechanics: ['extraRules'],
      vector: {
        // Exposure eases back when divided attention arrives — one new thing
        // at a time. The staircase will tighten it again from here.
        studyMs: 420,
        parTimeMs: 9_000,
        distractorCount: 0,
        custom: { legacyDifficulty: 'easy', peripheral: true, eccentricity: 0.45 },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 4,
      label: 'Split Focus',
      mechanics: ['extraRules', 'timePressure'],
      vector: {
        studyMs: 300,
        parTimeMs: 9_000,
        distractorCount: 0,
        custom: { legacyDifficulty: 'easy', peripheral: true, eccentricity: 0.62 },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'Clutter',
      mechanics: ['distractors'],
      vector: {
        // Distractors are the new mechanic, so exposure loosens again.
        studyMs: 380,
        parTimeMs: 10_000,
        distractorCount: 16,
        custom: { legacyDifficulty: 'medium', peripheral: true, eccentricity: 0.62 },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 6,
      label: 'Far Field',
      mechanics: ['distractors', 'timePressure'],
      vector: {
        studyMs: 240,
        parTimeMs: 10_000,
        distractorCount: 24,
        custom: { legacyDifficulty: 'medium', peripheral: true, eccentricity: 0.8 },
      },
      unlock: { minSessions: 4, minAccuracy: 0.88, minStreak: 3 },
    },
    {
      level: 7,
      label: 'Boss: Blink',
      mechanics: ['distractors', 'timePressure', 'boss'],
      isBoss: true,
      vector: {
        // Around ten frames at 60Hz. Fast, but still comfortably above the
        // floor where the display stops being reliably presented.
        studyMs: 160,
        parTimeMs: 10_000,
        distractorCount: 32,
        custom: { legacyDifficulty: 'hard', peripheral: true, eccentricity: 0.85 },
      },
      unlock: {},
    },
  ],
};
