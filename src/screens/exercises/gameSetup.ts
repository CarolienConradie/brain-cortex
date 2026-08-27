import type { Difficulty, ExerciseQuestion, ExerciseType } from '../../types';
import { getAvailableEngines, getEngine, getEnginesForDomain, ExerciseEngine } from '../../utils/engines';
import { getProgression } from '../../utils/engines/progressions';
import { DifficultyVector, LevelSpec, getLevel } from '../../utils/engines/levelSpec';

/**
 * How many questions a session should contain, given the player's level and
 * whether it's a boss round. Level 1 is intentionally shorter so the very
 * first exercise feels like a low-friction win; higher levels get longer
 * for more signal, and boss rounds get the longest session. The ramp keeps
 * going past L9 so the top of the ladder feels like a real test of
 * sustained focus rather than just "L1 with tighter par."
 */
export function getQuestionCount(level: number | undefined, isBoss: boolean): number {
  if (isBoss) return 15;
  if (level == null) return 10; // legacy difficulty-only sessions
  if (level <= 1) return 5;
  if (level <= 3) return 7;
  if (level <= 6) return 10;
  if (level <= 9) return 12;
  return 14;
}

/**
 * The pool of engines a session rotates through. Rules:
 *   - `marathon` mode: every available (non-hidden) engine — the Daily Skill
 *     Marathon, one question per game.
 *   - `mix` mode: rotate through every engine in this engine's domain, with
 *     the launched engine first.
 *   - default: just the launched engine.
 */
export function resolveEnginePool(input: {
  primary: ExerciseEngine;
  marathon?: boolean;
  mix?: boolean;
}): ExerciseEngine[] {
  if (input.marathon) return getAvailableEngines();
  if (input.mix) {
    const siblings = getEnginesForDomain(input.primary.meta.domain);
    return [
      input.primary,
      ...siblings.filter((e) => e.meta.type !== input.primary.meta.type),
    ];
  }
  return [input.primary];
}

/** The level spec + vector applicable to the session's launched engine. */
export function resolveLevelSpec(input: {
  exerciseType: ExerciseType;
  level: number | undefined;
}): { spec: LevelSpec | undefined; vector: DifficultyVector | undefined; isBoss: boolean } {
  if (input.level == null) return { spec: undefined, vector: undefined, isBoss: false };
  const progression = getProgression(input.exerciseType);
  if (!progression) return { spec: undefined, vector: undefined, isBoss: false };
  const spec = getLevel(progression, input.level);
  return { spec, vector: spec?.vector, isBoss: Boolean(spec?.isBoss) };
}

/**
 * For a given question, decide which engine's vector to use. Marathon mode
 * pulls each engine's own current level so every question feels like part
 * of the player's real climb; single/mix mode uses the shared level vector
 * only for the primary engine.
 */
export function resolveQuestionVector(input: {
  qEngine: ExerciseEngine;
  primaryEngine: ExerciseEngine;
  levelVector: DifficultyVector | undefined;
  marathon?: boolean;
  marathonLevels?: Partial<Record<ExerciseType, number>>;
}): DifficultyVector | undefined {
  if (input.marathon) {
    const perEngineLevel = input.marathonLevels?.[input.qEngine.meta.type] ?? 1;
    const perEngineProg = getProgression(input.qEngine.meta.type);
    return perEngineProg ? getLevel(perEngineProg, perEngineLevel)?.vector : undefined;
  }
  return input.qEngine === input.primaryEngine ? input.levelVector : undefined;
}

/**
 * Prevents back-to-back duplicate questions by re-rolling up to a small
 * number of times when the newly-generated question has the same "key" as
 * the previous one.
 */
export function generateNonDuplicateQuestion(input: {
  qEngine: ExerciseEngine;
  difficulty: Difficulty;
  vector: DifficultyVector | undefined;
  lastKey: string;
  maxAttempts?: number;
}): { question: ExerciseQuestion; key: string } {
  const keyOf = (x: ExerciseQuestion) => {
    const seq = x.payload?.sequence;
    if (Array.isArray(seq)) return (seq as string[]).join(',');
    if (x.displayText) return x.displayText;
    // Purely visual exercises (UFOV) carry no display text. Fall back to the
    // parts of the payload that define the trial, or every question would look
    // like a duplicate of the last one and burn the re-roll budget each time.
    const { centre, peripheral } = x.payload ?? {};
    if (centre != null) return `${centre}:${peripheral}`;
    return x.id;
  };
  const max = input.maxAttempts ?? 4;
  let q = input.qEngine.generateOne(input.difficulty, input.vector);
  let attempts = 0;
  while (attempts < max && keyOf(q) === input.lastKey) {
    q = input.qEngine.generateOne(input.difficulty, input.vector);
    attempts++;
  }
  return { question: q, key: keyOf(q) };
}

// Re-export for convenience so the screen imports one module for setup.
export { getEngine };
