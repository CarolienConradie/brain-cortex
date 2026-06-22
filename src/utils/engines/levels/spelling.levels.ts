import { LevelProgression } from '../levelSpec';

/**
 * Spelling level progression.
 *
 * Hints are the key axis here. The bank already carries a one-line meaning
 * hint per word; today every level shows it inline. The progression peels
 * the hint away over time:
 *
 *   L1–L2: hintLevel 2 — hint shown by default (original UX)
 *   L3–L4: hintLevel 1 — hint hidden behind an on-demand button; tapping it
 *          increments hintsUsed. The `noHintCompletions` unlock criterion
 *          gates progress on sessions cleared *without* tapping it.
 *   L5+:   hintLevel 0 — no hint surfaced at all; the player must recognise
 *          the correct spelling from the choices alone.
 *
 * Each level still maps to a legacy Difficulty so the BANK selection (word
 * length / obscurity) tracks the ladder too.
 */
export const spellingProgression: LevelProgression = {
  exerciseType: 'spelling',
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        parTimeMs: 12_000,
        hintLevel: 2,
        custom: { legacyDifficulty: 'beginner' },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Reader',
      mechanics: [],
      vector: {
        parTimeMs: 11_000,
        hintLevel: 2,
        custom: { legacyDifficulty: 'easy' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Speller',
      mechanics: ['hint'],
      vector: {
        parTimeMs: 11_000,
        hintLevel: 1,
        custom: { legacyDifficulty: 'easy' },
      },
      // Two no-hint clears proves the player can stand on their own.
      unlock: { minSessions: 3, minAccuracy: 0.85, noHintCompletions: 2 },
    },
    {
      level: 4,
      label: 'Scribe',
      mechanics: ['hint', 'timePressure'],
      vector: {
        parTimeMs: 10_000,
        hintLevel: 1,
        custom: { legacyDifficulty: 'medium' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, noHintCompletions: 2 },
    },
    {
      level: 5,
      label: 'Lexicographer',
      mechanics: ['hint'],
      vector: {
        parTimeMs: 10_000,
        hintLevel: 0,
        custom: { legacyDifficulty: 'medium' },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 6,
      label: 'Boss: Sudden Death',
      mechanics: ['hint', 'timePressure', 'boss'],
      isBoss: true,
      vector: {
        parTimeMs: 8_000,
        hintLevel: 0,
        custom: { legacyDifficulty: 'hard' },
      },
      // Top level — no further unlock criteria.
      unlock: {},
    },
  ],
};
