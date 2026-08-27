import { ExerciseType } from '../../types';
import { ExerciseEngine } from './types';
import { multiplicationEngine } from './multiplication';
import { timesTablesEngine } from './timesTables';
import { ufovEngine } from './ufov';
import { additionEngine } from './addition';
import { mentalMathEngine } from './mentalMath';
import { patternEngine } from './pattern';
import { oddOneOutEngine } from './oddOneOut';
import { equationFixEngine } from './equationFix';
import { memoryEngine } from './memory';
import { numberMemoryEngine } from './numberMemory';
import { attentionEngine } from './attention';
import { oddSymbolEngine } from './oddSymbol';
import { languageEngine } from './language';
import { spellingEngine } from './spelling';
import { stroopEngine } from './stroop';
import { analogiesEngine } from './analogies';
import { sentenceFixEngine } from './sentenceFix';
import { wordListRecallEngine } from './wordListRecall';

export * from './types';

/**
 * Registry of playable exercise engines. To add a new exercise type:
 *   1. Implement the ExerciseEngine interface in its own file.
 *   2. Register it here.
 * Everything else (game screen, scheduler, scoring) picks it up automatically.
 */
const ENGINES: Partial<Record<ExerciseType, ExerciseEngine>> = {
  // speed
  'mental-math': mentalMathEngine,
  'times-tables': timesTablesEngine,
  multiplication: multiplicationEngine,
  addition: additionEngine,
  // reasoning
  pattern: patternEngine,
  'odd-one-out': oddOneOutEngine,
  'equation-fix': equationFixEngine,
  // memory
  'memory-sequence': memoryEngine,
  'number-memory': numberMemoryEngine,
  'word-list-recall': wordListRecallEngine,
  // attention
  ufov: ufovEngine,
  'focus-count': attentionEngine,
  'odd-symbol': oddSymbolEngine,
  stroop: stroopEngine,
  // language
  'word-match': languageEngine,
  spelling: spellingEngine,
  analogies: analogiesEngine,
  'sentence-fix': sentenceFixEngine,
};

/** Get the engine for a type. Throws if the type isn't registered (yet). */
export function getEngine(type: ExerciseType): ExerciseEngine {
  const engine = ENGINES[type];
  if (!engine) {
    throw new Error(`No exercise engine registered for type "${type}"`);
  }
  return engine;
}

/** Whether a given exercise type is currently playable. */
export function isExerciseAvailable(type: ExerciseType): boolean {
  return Boolean(ENGINES[type]);
}

/**
 * All registered, *non-hidden* engines. Used by Train and the workout
 * scheduler. Hidden engines (e.g. Quick Add, retired by Mental Math) remain
 * resolvable via `getEngine(type)` so historical session data renders, but
 * never show up in catalogs.
 */
export function getAvailableEngines(): ExerciseEngine[] {
  return (Object.values(ENGINES).filter(Boolean) as ExerciseEngine[])
    .filter((e) => !e.meta.hidden);
}

/** Includes hidden engines — for analytics and admin / debug screens. */
export function getAllEngines(): ExerciseEngine[] {
  return Object.values(ENGINES).filter(Boolean) as ExerciseEngine[];
}

/** The (first) engine that trains a given cognitive domain, if any. */
export function getEngineForDomain(domain: string): ExerciseEngine | undefined {
  return getAvailableEngines().find((e) => e.meta.domain === domain);
}

/** All engines that train a given cognitive domain (for mixing up workouts). */
export function getEnginesForDomain(domain: string): ExerciseEngine[] {
  return getAvailableEngines().filter((e) => e.meta.domain === domain);
}
