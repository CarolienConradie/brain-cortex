import { ExerciseType } from '../../types';
import { ExerciseEngine } from './types';
import { multiplicationEngine } from './multiplication';
import { patternEngine } from './pattern';
import { memoryEngine } from './memory';
import { attentionEngine } from './attention';
import { languageEngine } from './language';

export * from './types';

/**
 * Registry of playable exercise engines. To add a new exercise type:
 *   1. Implement the ExerciseEngine interface in its own file.
 *   2. Register it here.
 * Everything else (game screen, scheduler, scoring) picks it up automatically.
 */
const ENGINES: Partial<Record<ExerciseType, ExerciseEngine>> = {
  multiplication: multiplicationEngine,
  pattern: patternEngine,
  'memory-sequence': memoryEngine,
  'focus-count': attentionEngine,
  'word-match': languageEngine,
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

/** All currently-registered engines (for catalog / scheduler use). */
export function getAvailableEngines(): ExerciseEngine[] {
  return Object.values(ENGINES).filter(Boolean) as ExerciseEngine[];
}

/** The (first) engine that trains a given cognitive domain, if any. */
export function getEngineForDomain(domain: string): ExerciseEngine | undefined {
  return getAvailableEngines().find((e) => e.meta.domain === domain);
}
