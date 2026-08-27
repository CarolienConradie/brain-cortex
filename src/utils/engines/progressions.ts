import { ExerciseType } from '../../types';
import { LevelProgression } from './levelSpec';
import { multiplicationProgression } from './levels/multiplication.levels';
import { timesTablesProgression } from './levels/timesTables.levels';
import { ufovProgression } from './levels/ufov.levels';
import { mentalMathProgression } from './levels/mentalMath.levels';
import { memoryProgression } from './levels/memory.levels';
import { spellingProgression } from './levels/spelling.levels';
import { patternProgression } from './levels/pattern.levels';
import { stroopProgression } from './levels/stroop.levels';
import { oddOneOutProgression } from './levels/oddOneOut.levels';
import { equationFixProgression } from './levels/equationFix.levels';
import { analogiesProgression } from './levels/analogies.levels';
import { makeScaffoldProgression } from './levels/scaffold';

// Exercise types that don't (yet) have a hand-authored, mechanic-rich
// progression. They get a generic 4-level scaffold so the player still
// sees the level ladder and gets mastery-based unlocks. When an engine is
// upgraded to consume DifficultyVector + custom mechanics, replace its
// scaffold entry with a dedicated progression.
const SCAFFOLDED: ExerciseType[] = [
  'addition',
  'number-memory',
  'word-list-recall',
  'focus-count',
  'odd-symbol',
  'word-match',
  'sentence-fix',
];

/**
 * Registry of per-exercise-type level progressions.
 *
 * Kept separate from the engine registry on purpose:
 *   - Engines own generation. Progressions own the unlock/level ladder.
 *   - This lets us roll out the new level system one exercise at a time
 *     without forcing every engine to be migrated in lockstep.
 *
 * Exercises with no progression registered behave as before — the store
 * sees `getProgression(type) === undefined` and skips unlock evaluation
 * entirely (no levels tracked, no toast events, no behaviour change).
 */

/**
 * Build the production registry. Exported so test setup can restore it
 * after a `__clearProgressionsForTesting()` call (jest runs files in shared
 * workers, so a wipe in one file leaks into the next unless we put the
 * standard set back).
 */
function buildDefaultRegistry(): Partial<Record<ExerciseType, LevelProgression>> {
  return {
    'mental-math': mentalMathProgression,
    multiplication: multiplicationProgression,
    'times-tables': timesTablesProgression,
    ufov: ufovProgression,
    'memory-sequence': memoryProgression,
    spelling: spellingProgression,
    pattern: patternProgression,
    stroop: stroopProgression,
    'odd-one-out': oddOneOutProgression,
    'equation-fix': equationFixProgression,
    analogies: analogiesProgression,
    ...Object.fromEntries(SCAFFOLDED.map((t) => [t, makeScaffoldProgression(t)])) as Partial<
      Record<ExerciseType, LevelProgression>
    >,
  };
}

const REGISTRY: Partial<Record<ExerciseType, LevelProgression>> = buildDefaultRegistry();

/** Returns the registered progression for an exercise type, if any. */
export function getProgression(type: ExerciseType): LevelProgression | undefined {
  return REGISTRY[type];
}

/** Returns all exercise types that currently have a progression registered. */
export function getProgressedExerciseTypes(): ExerciseType[] {
  return Object.keys(REGISTRY) as ExerciseType[];
}

/**
 * Test-only registration helper. Production code should populate the
 * registry by writing a static `register(...)` import at module-load time
 * once the first engine adopts a real progression. Until then this stays
 * the only way to inject one.
 */
export function __setProgressionForTesting(
  type: ExerciseType,
  progression: LevelProgression | undefined,
): void {
  if (progression == null) {
    delete REGISTRY[type];
  } else {
    REGISTRY[type] = progression;
  }
}

/** Test-only: wipe every registered progression. */
export function __clearProgressionsForTesting(): void {
  (Object.keys(REGISTRY) as ExerciseType[]).forEach((t) => delete REGISTRY[t]);
}

/**
 * Test-only: restore the production set of progressions. Call from `afterAll`
 * in any test file that wiped the registry, so later test files in the same
 * jest worker still see the standard registry.
 */
export function __restoreDefaultProgressionsForTesting(): void {
  __clearProgressionsForTesting();
  Object.assign(REGISTRY, buildDefaultRegistry());
}
