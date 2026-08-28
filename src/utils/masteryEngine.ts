import {
  DEFAULT_WINDOW_SIZE,
  LevelProgression,
  LevelSpec,
  UnlockCriteria,
  getLevel,
} from './engines/levelSpec';

/**
 * Mastery / unlock evaluator.
 *
 * Pure: derives the unlock status of an exercise's next level from its
 * progression spec, the current level, and a list of session records for that
 * exercise. Knows nothing about Zustand, AsyncStorage, or React.
 *
 * Records are typed structurally (MasterySessionLike) so this module doesn't
 * need to depend on SessionRecord's exact shape. When SessionRecord later
 * grows `level` / `hintsUsed` / `isBossRound`, it will satisfy this interface
 * with no changes here.
 */

/** Minimal shape this engine reads off a session record. */
export interface MasterySessionLike {
  /** Level the session was played at. */
  level: number;
  /** 0–1 accuracy for the session. */
  accuracy: number;
  /** Average response time (ms) for scoring; speed ratio uses this + par. */
  avgResponseTimeMs: number;
  /** Hints surfaced or used in the session (0 = no-hint completion). */
  hintsUsed?: number;
  /** Whether the session was a boss round. */
  isBossRound?: boolean;
}

/** One pending requirement reported back to the UI. */
export interface UnlockBlocker {
  kind: keyof UnlockCriteria;
  have: number;
  need: number;
}

export interface UnlockResult {
  /** The level the player is currently working at. */
  currentLevel: number;
  /** Highest level number the player has cleared the bar at. */
  highestUnlocked: number;
  /** The next level spec if one exists, else null. */
  nextLevel: LevelSpec | null;
  /** 0–1 average progress across the unlock criteria for the current level. */
  progressToNext: number;
  /** Criteria not yet met, with current vs required values. */
  blockers: UnlockBlocker[];
  /** True iff every criterion is met and a next level exists. */
  ready: boolean;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function avg(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

function speedRatio(avgResponseMs: number, parMs: number | undefined): number {
  if (!parMs || parMs <= 0) return 0;
  return clamp01(1 - avgResponseMs / parMs);
}

/**
 * For each criterion present on `unlock`, compute (have, need). The list mirrors
 * the order of fields on UnlockCriteria so reporting is stable.
 */
/**
 * Facts about the player that don't come from session history.
 *
 * Kept as an injected value rather than read here, so this module stays pure —
 * it must not know that a fact-mastery store exists, let alone import one.
 */
export interface MasteryContext {
  /** Items the exercise's own mastery model counts as known. */
  itemsMastered?: number;
}

function evaluateCriteria(
  unlock: UnlockCriteria,
  current: LevelSpec,
  sessionsAtLevel: MasterySessionLike[],
  context: MasteryContext,
): UnlockBlocker[] {
  const windowSize = unlock.windowSize ?? DEFAULT_WINDOW_SIZE;
  const recent = sessionsAtLevel.slice(-windowSize);
  const accuracyBar = unlock.minAccuracy ?? 0;

  const results: UnlockBlocker[] = [];

  if (unlock.minSessions != null) {
    results.push({
      kind: 'minSessions',
      have: sessionsAtLevel.length,
      need: unlock.minSessions,
    });
  }

  if (unlock.minAccuracy != null) {
    results.push({
      kind: 'minAccuracy',
      have: avg(recent.map((s) => s.accuracy)),
      need: unlock.minAccuracy,
    });
  }

  if (unlock.minStreak != null) {
    // Consecutive most-recent sessions meeting the accuracy bar (or 1.0 if no
    // minAccuracy was set — a "streak of perfects" is the sensible default).
    const bar = accuracyBar > 0 ? accuracyBar : 1;
    let streak = 0;
    for (let i = sessionsAtLevel.length - 1; i >= 0; i--) {
      if (sessionsAtLevel[i].accuracy >= bar) streak++;
      else break;
    }
    results.push({
      kind: 'minStreak',
      have: streak,
      need: unlock.minStreak,
    });
  }

  if (unlock.minItemsMastered != null) {
    results.push({
      kind: 'minItemsMastered',
      have: context.itemsMastered ?? 0,
      need: unlock.minItemsMastered,
    });
  }

  if (unlock.noHintCompletions != null) {
    const noHint = sessionsAtLevel.filter((s) => (s.hintsUsed ?? 0) === 0).length;
    results.push({
      kind: 'noHintCompletions',
      have: noHint,
      need: unlock.noHintCompletions,
    });
  }

  if (unlock.bossWinsRequired != null) {
    const bossBar = accuracyBar > 0 ? accuracyBar : 1;
    const wins = sessionsAtLevel.filter(
      (s) => s.isBossRound && s.accuracy >= bossBar,
    ).length;
    results.push({
      kind: 'bossWinsRequired',
      have: wins,
      need: unlock.bossWinsRequired,
    });
  }

  if (unlock.minSpeedRatio != null) {
    const ratios = recent.map((s) =>
      speedRatio(s.avgResponseTimeMs, current.vector.parTimeMs),
    );
    results.push({
      kind: 'minSpeedRatio',
      have: avg(ratios),
      need: unlock.minSpeedRatio,
    });
  }

  return results;
}

function progressOf(blockers: UnlockBlocker[]): number {
  if (blockers.length === 0) return 1;
  const ratios = blockers.map((b) => (b.need <= 0 ? 1 : clamp01(b.have / b.need)));
  return avg(ratios);
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Assess whether the player has mastered `currentLevel` enough to unlock the
 * next one in `progression`. `history` should be sessions for this one
 * exercise type (caller filters); records at other levels are ignored.
 */
export function assessUnlock(
  progression: LevelProgression,
  currentLevel: number,
  history: MasterySessionLike[],
  context: MasteryContext = {},
): UnlockResult {
  const current = getLevel(progression, currentLevel);
  const next = getLevel(progression, currentLevel + 1) ?? null;

  // No such level — degrade gracefully.
  if (!current) {
    return {
      currentLevel,
      highestUnlocked: currentLevel,
      nextLevel: null,
      progressToNext: 0,
      blockers: [],
      ready: false,
    };
  }

  // Already at the top — nothing to unlock.
  if (!next) {
    return {
      currentLevel,
      highestUnlocked: currentLevel,
      nextLevel: null,
      progressToNext: 1,
      blockers: [],
      ready: false,
    };
  }

  const sessionsAtLevel = history.filter((s) => s.level === currentLevel);
  const blockers = evaluateCriteria(current.unlock, current, sessionsAtLevel, context);
  const unmet = blockers.filter((b) => b.have < b.need);
  const ready = unmet.length === 0 && blockers.length > 0;

  return {
    currentLevel,
    highestUnlocked: ready ? currentLevel + 1 : currentLevel,
    nextLevel: next,
    progressToNext: progressOf(blockers),
    blockers: unmet,
    ready,
  };
}

/**
 * Replay `assessUnlock` across every level to find the highest one the player
 * has actually mastered, starting from level 1. Useful when reconstructing
 * state from history (e.g. on store migration or after sign-in cloud sync).
 */
export function deriveHighestUnlocked(
  progression: LevelProgression,
  history: MasterySessionLike[],
): number {
  let level = 1;
  // With procedural extension in play the ladder is effectively infinite, so
  // cap the walk at a sane ceiling. In practice a player would never hit
  // this — but the guard is here in case someone imports a monster session
  // history and every level's criteria fire at once.
  const ceiling = progression.extension
    ? progression.levels.length + 200
    : progression.levels.length;
  while (level < ceiling) {
    const r = assessUnlock(progression, level, history);
    if (!r.ready) break;
    level++;
  }
  return level;
}
