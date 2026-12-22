import { ExerciseType } from '../types';
import { ExerciseLevelState } from '../store/progressMigration';
import { LevelProgression } from './engines/levelSpec';
import { getProgression, getProgressedExerciseTypes } from './engines/progressions';

/**
 * Per-exercise + aggregate mastery view across every registered progression.
 *
 * Pure: callers (Profile screen, future analytics) compose this with
 * sessionHistory + exerciseLevels straight off the store. Knows nothing about
 * the engine registry beyond the progression lookup.
 */

export interface MasteryRow {
  exerciseType: ExerciseType;
  progression: LevelProgression;
  /** Highest level the player has unlocked (clamped 1..totalLevels). */
  highestUnlocked: number;
  /** Total number of levels in this exercise's progression. */
  totalLevels: number;
  /** 0–1 fraction unlocked. Level 1 of an N-level ladder = 1/N, not 0. */
  fractionUnlocked: number;
  /** Boss-round sessions the player has played for this exercise. */
  bossSessions: number;
  /** Sessions completed at hintsUsed === 0 (only meaningful when the
   *  progression actually exposes a hint mechanic, caller can use
   *  `hasHintMechanic` to gate UI). */
  noHintSessions: number;
  /** True if any level in the progression uses hintLevel < 2. */
  hasHintMechanic: boolean;
}

export interface MasterySummary {
  rows: MasteryRow[];
  /** Sum of highestUnlocked across every progression. */
  totalLevelsUnlocked: number;
  /** Sum of progression lengths. */
  totalLevelsAvailable: number;
  /** Boss-round sessions completed across every exercise. */
  bossSessions: number;
  /** Sessions cleared with hintsUsed === 0 in hint-enabled progressions. */
  noHintSessions: number;
}

/**
 * Minimal session shape, engineered to match SessionRecord but stated locally
 * so this module doesn't depend on the store's exact field set.
 */
export interface SessionLike {
  exerciseType: ExerciseType;
  isBossRound?: boolean;
  hintsUsed?: number;
  accuracy: number;
  /** Set on a Marathon, which is no single exercise's session. */
  parts?: unknown[];
  /** Set on a Mix: the hints used on this exercise, not on the others in it. */
  ownShare?: { hintsUsed: number };
}

function clampPositive(n: number, max: number): number {
  if (n < 1) return 1;
  if (n > max) return max;
  return n;
}

function progressionHasHintMechanic(progression: LevelProgression): boolean {
  return progression.levels.some((l) => {
    const v = l.vector.hintLevel;
    return v != null && v < 2;
  });
}

/**
 * Build a MasterySummary. Sorting order in `rows` is deterministic:
 *   1. Higher `fractionUnlocked` first.
 *   2. Ties broken by progression registration order.
 */
export function buildMasterySummary(
  sessionHistory: SessionLike[],
  exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>>,
  progressedTypes: ExerciseType[] = getProgressedExerciseTypes(),
): MasterySummary {
  const rows: MasteryRow[] = [];
  let totalLevelsUnlocked = 0;
  let totalLevelsAvailable = 0;
  let bossSessions = 0;
  let noHintSessions = 0;

  for (const type of progressedTypes) {
    const progression = getProgression(type);
    if (!progression || progression.levels.length === 0) continue;

    const totalLevels = progression.levels.length;
    const rawHighest = exerciseLevels[type]?.highestUnlocked ?? 1;
    const highest = clampPositive(rawHighest, totalLevels);

    const hasHintMechanic = progressionHasHintMechanic(progression);
    const sessionsForType = sessionHistory.filter((s) => s.exerciseType === type && !s.parts);
    const boss = sessionsForType.filter((s) => s.isBossRound).length;
    const noHint = hasHintMechanic
      ? sessionsForType.filter((s) => (s.ownShare?.hintsUsed ?? s.hintsUsed ?? 0) === 0).length
      : 0;

    rows.push({
      exerciseType: type,
      progression,
      highestUnlocked: highest,
      totalLevels,
      fractionUnlocked: highest / totalLevels,
      bossSessions: boss,
      noHintSessions: noHint,
      hasHintMechanic,
    });

    totalLevelsUnlocked += highest;
    totalLevelsAvailable += totalLevels;
    bossSessions += boss;
    noHintSessions += noHint;
  }

  // Stable sort: keep registration order for ties so the UI doesn't shuffle
  // when fractions are equal.
  rows.sort((a, b) => b.fractionUnlocked - a.fractionUnlocked);

  return {
    rows,
    totalLevelsUnlocked,
    totalLevelsAvailable,
    bossSessions,
    noHintSessions,
  };
}
