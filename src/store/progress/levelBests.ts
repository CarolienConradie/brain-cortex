import type { ExerciseType, SessionResult } from '../../types';
import { LevelBest, mergeLevelBest } from '../progressStore';

/**
 * The before/after snapshot the Results screen renders. Powers the "🎉 New
 * best!" / "First clear!" / "★★ → ★★★" copy and the confetti trigger. Every
 * field is derived from the same session so Results doesn't have to do any
 * comparison work of its own.
 */
export interface BestDelta {
  exerciseType: ExerciseType;
  level: number;
  previousBestScore: number;
  newBestScore: number;
  sessionScore: number;
  isNewBest: boolean;
  previousStars: 0 | 1 | 2 | 3;
  newStars: 0 | 1 | 2 | 3;
  isNewStarTier: boolean;
  /** True when the player has never cleared this level before this session. */
  isFirstClear: boolean;
}

export interface LevelBestUpdate {
  bestPerLevel: Partial<Record<ExerciseType, Record<number, LevelBest>>>;
  delta: BestDelta | null;
}

/**
 * Update the per-(exercise, level) best-ever record with this session's
 * outcome and produce the Results-screen delta.
 *
 * Returns `{ delta: null }` for sessions with no `result.level` (legacy
 * workouts that predate the level system) so the caller can leave the delta
 * pending state untouched.
 */
export function applyLevelBest(
  prevBestPerLevel: Partial<Record<ExerciseType, Record<number, LevelBest>>>,
  result: SessionResult,
): LevelBestUpdate {
  if (result.level == null) {
    return { bestPerLevel: prevBestPerLevel, delta: null };
  }

  const typeBucket = prevBestPerLevel[result.exerciseType] ?? {};
  const prevBest = typeBucket[result.level];
  const merged = mergeLevelBest(prevBest, result);

  const previousStars = prevBest?.stars ?? 0;
  const previousBestScore = prevBest?.bestScore ?? 0;

  const delta: BestDelta = {
    exerciseType: result.exerciseType,
    level: result.level,
    previousBestScore,
    newBestScore: merged.bestScore,
    sessionScore: result.totalScore,
    // Strictly greater than the previous best — a session that ties the
    // previous best is not a "new" best, just a repeat.
    isNewBest: result.totalScore > previousBestScore,
    previousStars,
    newStars: merged.stars,
    isNewStarTier: merged.stars > previousStars,
    isFirstClear: (prevBest?.plays ?? 0) === 0,
  };

  return {
    bestPerLevel: {
      ...prevBestPerLevel,
      [result.exerciseType]: { ...typeBucket, [result.level]: merged },
    },
    delta,
  };
}
