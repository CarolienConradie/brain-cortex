import { ExerciseType } from '../types';
import { ExerciseLevelState } from '../store/progressMigration';
import { LevelProgression, LevelSpec } from './engines/levelSpec';
import {
  MasteryContext,
  MasterySessionLike,
  UnlockBlocker,
  UnlockResult,
  assessUnlock,
} from './masteryEngine';
import { getProgression, getProgressedExerciseTypes } from './engines/progressions';
import { getAvailableEngines } from './engines';

/**
 * The exercise the player is closest to unlocking next.
 *
 * Pure: derived from session history + the per-exercise level state. Used by
 * HomeScreen to surface a single "tap-here-next" prompt across every
 * registered progression.
 */

export interface SessionLike {
  exerciseType: ExerciseType;
  accuracy: number;
  avgResponseTimeMs: number;
  level?: number;
  hintsUsed?: number;
  isBossRound?: boolean;
}

export interface ClosestToUnlock {
  exerciseType: ExerciseType;
  progression: LevelProgression;
  currentLevel: number;
  nextLevel: LevelSpec;
  progressToNext: number;
  blockers: UnlockBlocker[];
  /** Full assessUnlock result for callers that want more detail. */
  assessment: UnlockResult;
}

/**
 * Find the exercise with the highest `progressToNext` whose next level is
 * unlockable (i.e. not at the top of the ladder). Ties are broken by
 * registration order so the answer is stable from render to render.
 *
 * Returns null when no progressed exercise has a next level — e.g. every
 * progression is at its top, or no progressions are registered.
 */
export function pickClosestToUnlock(
  sessionHistory: SessionLike[],
  exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>>,
  progressedTypes?: ExerciseType[],
  /** Per-exercise mastery context — e.g. how much of the times-table grid is known. */
  contextFor: (type: ExerciseType) => MasteryContext = () => ({}),
): ClosestToUnlock | null {
  let best: ClosestToUnlock | null = null;

  // Retired engines keep their progression registered so old sessions still
  // render in Analytics, but prompting the player to unlock a level on an
  // exercise that isn't in the Train list is a dead end — Home was surfacing
  // "Times Tables · Grandmaster" for the hidden `multiplication` engine.
  // An explicit list overrides this: the caller asked for exactly those.
  const types = progressedTypes
    ?? getProgressedExerciseTypes().filter((t) => playableTypes().has(t));

  for (const type of types) {
    const progression = getProgression(type);
    if (!progression) continue;

    const currentLevel = exerciseLevels[type]?.currentLevel ?? 1;
    const masteryHistory: MasterySessionLike[] = sessionHistory
      .filter((s) => s.exerciseType === type)
      .map((s) => ({
        level: s.level ?? currentLevel,
        accuracy: s.accuracy,
        avgResponseTimeMs: s.avgResponseTimeMs,
        hintsUsed: s.hintsUsed,
        isBossRound: s.isBossRound,
      }));

    const assessment = assessUnlock(progression, currentLevel, masteryHistory, contextFor(type));
    if (!assessment.nextLevel) continue; // already at the top of the ladder

    const candidate: ClosestToUnlock = {
      exerciseType: type,
      progression,
      currentLevel,
      nextLevel: assessment.nextLevel,
      progressToNext: assessment.progressToNext,
      blockers: assessment.blockers,
      assessment,
    };

    if (!best || candidate.progressToNext > best.progressToNext) {
      best = candidate;
    }
  }

  return best;
}

/**
 * Short blocker summary — joins the top blockers with " · ". Used by
 * HomeScreen and the level ladder to render a one-liner that fits in a card.
 */
export function summarizeBlockers(blockers: UnlockBlocker[], limit = 2): string {
  return blockers
    .slice(0, limit)
    .map((b) => formatBlocker(b))
    .join(' · ');
}

function playableTypes(): Set<ExerciseType> {
  return new Set(getAvailableEngines().map((e) => e.meta.type));
}

function formatBlocker(b: UnlockBlocker): string {
  switch (b.kind) {
    case 'minSessions':       return `${b.have}/${b.need} sessions`;
    case 'minAccuracy':       return `${Math.round(b.have * 100)}/${Math.round(b.need * 100)}% accuracy`;
    case 'minStreak':         return `streak ${b.have}/${b.need}`;
    case 'noHintCompletions': return `no-hint ${b.have}/${b.need}`;
    case 'bossWinsRequired':  return `boss wins ${b.have}/${b.need}`;
    case 'minSpeedRatio':     return `speed ${Math.round(b.have * 100)}/${Math.round(b.need * 100)}%`;
    case 'minItemsMastered':  return `${b.have}/${b.need} facts known`;
    default:                  return `${b.kind} ${b.have}/${b.need}`;
  }
}
