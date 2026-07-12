import type { ExerciseType } from '../../types';
import type { LevelProgression } from '../../utils/engines/levelSpec';
import { assessUnlock, MasterySessionLike } from '../../utils/masteryEngine';
import type { ExerciseLevelState } from '../progressMigration';
import type { SessionRecord, PendingExerciseUnlock } from '../progressStore';

export interface LevelUnlockResult {
  levelState: ExerciseLevelState;
  newUnlock: PendingExerciseUnlock | null;
}

/**
 * Given a session's outcome and the history of prior sessions for the same
 * exercise, evaluate whether the played level unlocks the next one.
 *
 * Two invariants worth stating:
 *
 *   1. `highestUnlocked` is a ratchet — it only ever grows. A bad session at
 *      L5 does not lock the player back to L4.
 *   2. The active `currentLevel` auto-advances **only** when the player was
 *      already at the previous ceiling. If the player deliberately revisited
 *      an earlier level, they stay there after the session — they chose that
 *      level for a reason (streak farm, replay for stars, warm-up).
 */
export function evaluateLevelUnlock(input: {
  exerciseType: ExerciseType;
  playedLevel: number | undefined;
  progression: LevelProgression;
  prevState: ExerciseLevelState | undefined;
  historyForType: readonly Pick<SessionRecord, 'level' | 'accuracy' | 'avgResponseTimeMs' | 'hintsUsed' | 'isBossRound'>[];
}): LevelUnlockResult {
  const prev = input.prevState ?? { highestUnlocked: 1, currentLevel: 1 };
  const playedLevel = input.playedLevel ?? prev.currentLevel;

  const masterySessions: MasterySessionLike[] = input.historyForType.map((r) => ({
    level: r.level ?? prev.currentLevel,
    accuracy: r.accuracy,
    avgResponseTimeMs: r.avgResponseTimeMs,
    hintsUsed: r.hintsUsed,
    isBossRound: r.isBossRound,
  }));

  const assessment = assessUnlock(input.progression, playedLevel, masterySessions);
  const nextHighest = Math.max(prev.highestUnlocked, assessment.highestUnlocked);
  const nextCurrent =
    nextHighest > prev.highestUnlocked && prev.currentLevel === prev.highestUnlocked
      ? nextHighest
      : prev.currentLevel;

  const newUnlock: PendingExerciseUnlock | null =
    nextHighest > prev.highestUnlocked
      ? { type: input.exerciseType, fromLevel: prev.highestUnlocked, toLevel: nextHighest }
      : null;

  return {
    levelState: { highestUnlocked: nextHighest, currentLevel: nextCurrent },
    newUnlock,
  };
}
