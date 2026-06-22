import { ExerciseType } from '../../../types';
import { LevelProgression } from '../levelSpec';

/**
 * Scaffold progression — a 4-level ladder mapped to the legacy beginner /
 * easy / medium / hard difficulties.
 *
 * Used for engines that haven't yet been migrated to consume `DifficultyVector`
 * directly. The engine ignores the vector knobs and keeps generating from the
 * Difficulty string (via `levelToLegacyDifficulty`), but the player gets:
 *   - a level ladder in ExerciseListScreen with mastery-gated unlocks
 *   - the same store wiring (assessUnlock, pendingExerciseUnlocks)
 *
 * When an engine is later migrated to consume the vector and gets its own
 * mechanic-rich progression, the scaffold registration is replaced.
 */
export function makeScaffoldProgression(type: ExerciseType): LevelProgression {
  return {
    exerciseType: type,
    levels: [
      {
        level: 1,
        label: 'Apprentice',
        mechanics: [],
        vector: {
          parTimeMs: 13_000,
          custom: { legacyDifficulty: 'beginner' },
        },
        unlock: { minSessions: 2, minAccuracy: 0.8 },
      },
      {
        level: 2,
        label: 'Cadet',
        mechanics: [],
        vector: {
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
          parTimeMs: 6_000,
          custom: { legacyDifficulty: 'hard' },
        },
        // Top of the scaffold — future per-engine PRs add a real boss above.
        unlock: {},
      },
    ],
  };
}
