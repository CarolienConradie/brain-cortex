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
  /**
   * Items the exercise's own mastery model counts as known — for Times Tables,
   * cells of the 12 x 12 grid answered correctly and fast enough to be recall.
   *
   * Session counts and accuracy say you turned up and did well on the questions
   * you happened to be asked. For an exercise whose whole point is covering a
   * fixed body of facts, that isn't the same as knowing them, so the top levels
   * gate on the grid itself.
   */
  minItemsMastered?: number;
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

/**
 * Config for procedurally generating levels *past* the last hand-authored
 * one. Turns the ladder into a Candy Crush-style endless climb: the player
 * always has a "next level" ahead of them, with knobs continuing to tighten
 * on the same axes the hand-authored ceiling used.
 */
export interface ExtensionConfig {
  /**
   * Milliseconds to shave off `parTimeMs` per tier past the last authored
   * level, if the last vector has a par time. Positive = tighter each step.
   * Never allowed to drop below `minParTimeMs`.
   */
  parTimeStepMs?: number;
  /** Floor for procedurally-tightened par times. */
  minParTimeMs?: number;
  /**
   * Extra distractors added every N tiers (rounded floor). Capped at
   * `maxDistractorCount`. Optional; only engines that use distractors need it.
   */
  distractorEvery?: number;
  maxDistractorCount?: number;
  /**
   * Every this-many-tiers past the last authored boss, mark a level as a
   * new boss round. Set 6 for "boss every 6 procedural levels". If 0/absent,
   * no procedural boss rounds are emitted.
   */
  bossEveryTiers?: number;
  /**
   * Item-count (memory sequence length, etc.) step per tier. Optional.
   */
  itemCountStep?: number;
  maxItemCount?: number;
  /**
   * Overrides to merge into `vector.custom` for every procedural tier. E.g.
   * `{ allowNegative: true }` for math levels that should always allow
   * negatives past the last authored one.
   */
  customOverrides?: Record<string, unknown>;
}

/** An ordered set of levels for a single exercise type. */
export interface LevelProgression {
  exerciseType: ExerciseType;
  levels: LevelSpec[];
  /** Optional — when set, `getLevel()` procedurally generates past `levels.length`. */
  extension?: ExtensionConfig;
}

/**
 * Procedural tier names for endless-ladder levels. Each pool of 3 uses a name
 * shared with a "1/2/3" suffix, then rotates to the next pool. So L13/14/15
 * are `Ascendant 1/2/3`, L16/17/18 are `Transcendent 1/2/3`, etc. After all
 * pools are exhausted the names loop back around with an incremented cycle
 * number — Candy-Crush style, players never truly "finish" the ladder.
 */
const PROCEDURAL_TIER_NAMES = [
  'Ascendant',
  'Transcendent',
  'Cosmic',
  'Infinite',
  'Legendary',
  'Eternal',
];

/**
 * Compute the procedural label for level `n` past the last hand-authored level.
 * `n` is the *offset* past authored (so 1 = first procedural level).
 */
function proceduralLabel(offset: number, isBoss: boolean): string {
  if (isBoss) return `Boss: Tier ${Math.ceil(offset / 3) + 12}`;
  const inTier = ((offset - 1) % 3) + 1;
  const tierIdx = Math.floor((offset - 1) / 3);
  const cycle = Math.floor(tierIdx / PROCEDURAL_TIER_NAMES.length);
  const name = PROCEDURAL_TIER_NAMES[tierIdx % PROCEDURAL_TIER_NAMES.length];
  return cycle === 0 ? `${name} ${inTier}` : `${name} ${inTier} · ✨${cycle + 1}`;
}

/**
 * Build a procedural LevelSpec for a level past the hand-authored ceiling.
 * Takes the last authored spec as a base, then applies the extension config
 * to tighten knobs by `offset` steps.
 */
function buildProceduralLevel(
  levelNum: number,
  offset: number,
  base: LevelSpec,
  ext: ExtensionConfig,
): LevelSpec {
  const isBoss = ext.bossEveryTiers != null && ext.bossEveryTiers > 0
    && offset % ext.bossEveryTiers === 0;

  // Vector tightening.
  const nextVector: DifficultyVector = { ...base.vector };
  if (base.vector.parTimeMs != null && ext.parTimeStepMs) {
    const stepped = base.vector.parTimeMs - ext.parTimeStepMs * offset;
    nextVector.parTimeMs = ext.minParTimeMs != null
      ? Math.max(ext.minParTimeMs, stepped)
      : Math.max(1_500, stepped);
  }
  if (base.vector.distractorCount != null && ext.distractorEvery) {
    const bump = Math.floor(offset / ext.distractorEvery);
    const stepped = base.vector.distractorCount + bump;
    nextVector.distractorCount = ext.maxDistractorCount != null
      ? Math.min(ext.maxDistractorCount, stepped)
      : stepped;
  }
  if (base.vector.itemCount != null && ext.itemCountStep) {
    const stepped = base.vector.itemCount + ext.itemCountStep * offset;
    nextVector.itemCount = ext.maxItemCount != null
      ? Math.min(ext.maxItemCount, stepped)
      : stepped;
  }
  if (ext.customOverrides) {
    nextVector.custom = { ...(base.vector.custom ?? {}), ...ext.customOverrides };
  }

  // Boss rounds every N tiers get a matching label; otherwise use the
  // rotating tier-name scheme.
  const label = proceduralLabel(offset, isBoss);

  // Strip the `boss` mechanic chip from the base's mechanics when the new
  // level isn't itself a boss — otherwise every procedural row inherits the
  // boss chip from the last hand-authored boss, which confuses the UI.
  const mechanics = isBoss
    ? Array.from(new Set([...base.mechanics.filter((m) => m !== 'boss'), 'boss' as const]))
    : base.mechanics.filter((m) => m !== 'boss');

  return {
    level: levelNum,
    label,
    mechanics,
    vector: nextVector,
    // Every procedural level has the same standard unlock bar. It's not a
    // boss victory-gate, just steady practice: play a few, hold accuracy.
    unlock: isBoss
      ? { bossWinsRequired: 1 }
      : { minSessions: 3, minAccuracy: 0.85 },
    isBoss: isBoss || undefined,
  };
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

/**
 * Find a level by number. Falls through to procedural generation when the
 * requested level is past the hand-authored ceiling AND the progression has
 * an `extension` config — so the ladder is effectively endless for engines
 * that opt in. Legacy engines with no extension config return undefined past
 * their max, matching the old behaviour.
 */
export function getLevel(
  progression: LevelProgression,
  level: number,
): LevelSpec | undefined {
  const authored = progression.levels.find((l) => l.level === level);
  if (authored) return authored;
  if (level <= progression.levels.length) return undefined;
  const ext = progression.extension;
  if (!ext) return undefined;
  const base = progression.levels[progression.levels.length - 1];
  const offset = level - progression.levels.length;
  return buildProceduralLevel(level, offset, base, ext);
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
