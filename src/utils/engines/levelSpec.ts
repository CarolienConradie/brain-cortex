import { Difficulty, ExerciseType } from '../../types';

/**
 * Schema for level-based exercise progression.
 *
 * Two concepts:
 *   - DifficultyVector — what the engine should *generate* at a level. A bag of
 *     tunable knobs (item count, distractors, hints, time pressure, etc.).
 *     Engines pick the knobs they care about and ignore the rest.
 *   - UnlockCriteria — what the *player* must achieve at one level before the
 *     next one opens. Mastery, not just attempts.
 *
 * The combination — vector + criteria — is a LevelSpec. An ordered list of
 * LevelSpecs is a LevelProgression and belongs to a single ExerciseType.
 *
 * This file is pure: no React Native imports, safe for unit tests and the docs
 * site.
 */

/** Labels for the new mechanics each level can introduce. Used for UI copy. */
export type Mechanic =
  | 'distractors'
  | 'hint'
  | 'timePressure'
  | 'memoryLoad'
  | 'mixedSkills'
  | 'abstraction'
  | 'extraRules'
  | 'noUndo'
  | 'boss';

/** Player-facing label for a mechanic — short enough to fit on a chip. */
export function humanizeMechanic(m: Mechanic): string {
  switch (m) {
    case 'distractors':  return 'distractors';
    case 'hint':         return 'fewer hints';
    case 'timePressure': return 'tighter par';
    case 'memoryLoad':   return 'memory load';
    case 'mixedSkills':  return 'mixed skills';
    case 'abstraction':  return 'abstraction';
    case 'extraRules':   return 'new rules';
    case 'noUndo':       return 'no undo';
    case 'boss':         return 'boss round';
  }
}

/**
 * The configuration vector engines consume to generate questions at a level.
 * Every field is optional — engines read only what they support, and any extra
 * engine-specific knobs go under `custom`.
 */
export interface DifficultyVector {
  /** Sequence length, operand-range size, item count, etc. */
  itemCount?: number;
  /** Distractor options injected alongside the correct answer. */
  distractorCount?: number;
  /** 0 = no hint, 1 = subtle hint, 2 = full hint. */
  hintLevel?: 0 | 1 | 2;
  /** Reference par time per question (ms). Used by scoring, not a hard limit. */
  parTimeMs?: number;
  /** Study phase duration for "study then recall" exercises (ms). */
  studyMs?: number;
  /** Hard per-question time limit (ms). Undefined / 0 = untimed (default). */
  timeLimitMs?: number;
  /** Engine-defined 0..3 abstraction scale (e.g. digits → symbols → shapes). */
  abstraction?: number;
  /** Extra rule constraints layered on top of the base task. */
  ruleCount?: number;
  /** Other exercise types to interleave for "mixed skills" rounds. */
  mixDomains?: ExerciseType[];
  /** Engine-specific overrides for knobs not covered above. */
  custom?: Record<string, unknown>;
}

/**
 * What the player must demonstrate at this level to unlock the next.
 * Every field is optional; only the ones present are evaluated. A level with
 * an empty `UnlockCriteria` is effectively "always unlocked once attempted".
 */
export interface UnlockCriteria {
  /** Minimum sessions played at this level. */
  minSessions?: number;
  /** Minimum rolling-window accuracy (0–1). */
  minAccuracy?: number;
  /** Window size for accuracy / streak calculations. Default 5. */
  windowSize?: number;
  /** Consecutive most-recent sessions meeting `minAccuracy`. */
  minStreak?: number;
  /** Sessions cleared with hintLevel observed as 0. */
  noHintCompletions?: number;
  /** Boss-round successes (passed boss session counts). */
  bossWinsRequired?: number;
  /** Average speed ratio over window (0–1, 1 = instant relative to par). */
  minSpeedRatio?: number;
}

/** A single level within an exercise's progression. */
export interface LevelSpec {
  /** 1-based level number, contiguous within a progression. */
  level: number;
  /** Short label shown in UI ("Apprentice", "Boss: Sprint"). */
  label: string;
  /** Mechanics introduced (or emphasised) at this level. */
  mechanics: Mechanic[];
  /** Generation knobs for this level. */
  vector: DifficultyVector;
  /** Mastery bar to unlock the NEXT level from this one. */
  unlock: UnlockCriteria;
  /** Whether this level is a boss round. */
  isBoss?: boolean;
}

/** An ordered set of levels for a single exercise type. */
export interface LevelProgression {
  exerciseType: ExerciseType;
  levels: LevelSpec[];
}

/** Default window size when a criterion omits it. */
export const DEFAULT_WINDOW_SIZE = 5;

/**
 * Back-compat: an engine that hasn't yet been migrated to consume
 * `DifficultyVector` directly can still be driven by a `Difficulty` string.
 * Levels carry their legacy difficulty under `vector.custom.legacyDifficulty`
 * during the transition. This helper resolves it, with a sensible fallback.
 */
export function levelToLegacyDifficulty(
  progression: LevelProgression,
  level: number,
  fallback: Difficulty = 'beginner',
): Difficulty {
  const spec = getLevel(progression, level);
  const raw = spec?.vector.custom?.legacyDifficulty;
  if (raw === 'beginner' || raw === 'easy' || raw === 'medium' || raw === 'hard') {
    return raw;
  }
  return fallback;
}

// ─── Schema helpers (pure) ───────────────────────────────────────────────────

/** Find a level by number; returns undefined if missing. */
export function getLevel(
  progression: LevelProgression,
  level: number,
): LevelSpec | undefined {
  return progression.levels.find((l) => l.level === level);
}

/**
 * Validate a progression's invariants: at least one level, levels are
 * contiguous 1..N, and each unlock has at least one criterion (so progress
 * isn't auto-granted on the first session). Returns the list of problems;
 * empty array means valid.
 */
export function validateProgression(progression: LevelProgression): string[] {
  const errors: string[] = [];
  const { levels } = progression;

  if (levels.length === 0) {
    errors.push('progression has no levels');
    return errors;
  }

  for (let i = 0; i < levels.length; i++) {
    const expected = i + 1;
    if (levels[i].level !== expected) {
      errors.push(`level at index ${i} should be numbered ${expected}, got ${levels[i].level}`);
    }
  }

  // The last level has no "next" to unlock, so its unlock criteria don't
  // matter. Every earlier level must gate progression with at least one
  // criterion.
  for (let i = 0; i < levels.length - 1; i++) {
    const { unlock } = levels[i];
    const hasCriterion =
      unlock.minSessions != null ||
      unlock.minAccuracy != null ||
      unlock.minStreak != null ||
      unlock.noHintCompletions != null ||
      unlock.bossWinsRequired != null ||
      unlock.minSpeedRatio != null;
    if (!hasCriterion) {
      errors.push(`level ${levels[i].level} has no unlock criteria but is not the last level`);
    }
  }

  return errors;
}
