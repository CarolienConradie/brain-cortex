import type { InteractionKind } from '../../types';
import { getAvailableEngines, ExerciseEngine } from '../../utils/engines';

/**
 * Which engines the first-run baseline can assess.
 *
 * Kept out of the screen so it can be tested without pulling React Native into
 * the runner — and because getting it wrong breaks the very first thing a new
 * user sees.
 */

/**
 * Interaction kinds the baseline screen knows how to draw.
 *
 * The baseline is a cut-down version of the game screen and deliberately does
 * not carry every interaction the app supports. Registering an engine whose
 * interaction isn't here used to mean a first-run user hit a question with no
 * visible content and no way to answer it — which is exactly what adding Wide
 * Vision (UFOV) did. Filtering on this list means an unsupported interaction
 * quietly sits out the baseline instead of breaking onboarding.
 */
export const BASELINE_INTERACTIONS: InteractionKind[] = [
  'numeric-input',
  'multiple-choice',
  'sequence-recall',
];

/**
 * Engines the baseline can assess.
 *
 * Beyond the rendering constraint there's a measurement one: a briefly-flashed
 * task like Wide Vision needs instruction to mean anything. Asked cold, before
 * the app has explained where to look, it would measure confusion rather than
 * attention — and hand a new player a bewildering first impression. Attention
 * is already covered here by Stroop.
 */
export function baselineEngines(): ExerciseEngine[] {
  return getAvailableEngines().filter((e) =>
    BASELINE_INTERACTIONS.includes(e.meta.interaction),
  );
}
