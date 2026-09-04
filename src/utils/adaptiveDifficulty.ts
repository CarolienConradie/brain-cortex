import { DifficultyVector, LevelProgression, getLevel } from './engines/levelSpec';

/**
 * Keeps a session in the difficulty sweet spot — hard enough to drive learning,
 * easy enough to stay motivating.
 *
 * ── Why 85% ──────────────────────────────────────────────────────────────────
 * Wilson, Shenhav, Straccia & Cohen (2019), "The Eighty Five Percent Rule for
 * optimal learning" (Nature Communications), derived the training error rate
 * that maximises rate of learning for gradient-descent-style learners: ~15.87%
 * error, i.e. ~85% accuracy. Too easy and there's no error signal to learn
 * from; too hard and the signal is swamped by noise. That converges with
 * Csikszentmihalyi's challenge/skill balance (boredom below, anxiety above) and
 * with Vygotsky's zone of proximal development — three traditions landing on
 * the same band.
 *
 * ── How ──────────────────────────────────────────────────────────────────────
 * A weighted up-down staircase (Kaernbach, 1991). To converge on proportion
 * correct `p`, the step taken after an error must be larger than the step after
 * a correct answer by the ratio p / (1 - p). At p = 0.85 that's 5.67 : 1 —
 * errors are rare at the target, so each one has to count for more.
 *
 * The scale we move along is the player's own level ladder: `intensity` 0 means
 * "exactly this level's vector", 1 means "next level's vector", and we
 * interpolate the continuous knobs in between. Mechanics (backward recall,
 * symbol pool, which tables) are never interpolated — flipping a rule mid
 * session is disorienting, and the level the player chose should keep meaning
 * what it says. Only the load knobs move.
 */

/** The accuracy this staircase converges on. See Wilson et al. (2019). */
export const TARGET_ACCURACY = 0.85;

/** Step taken toward "harder" after a correct answer, in level-fractions. */
const STEP_HARDER = 0.04;

/**
 * Step taken toward "easier" after a miss. The ratio to STEP_HARDER is what
 * sets the convergence point: p / (1 - p) = 0.85 / 0.15 ≈ 5.67.
 */
const STEP_EASIER = STEP_HARDER * (TARGET_ACCURACY / (1 - TARGET_ACCURACY));

/**
 * Where a player starts in a level we've never seen them play. Deliberately
 * gentle: a first encounter with a new level should be winnable. Getting
 * everything right early is a good thing — it builds the habit, and the
 * staircase below climbs quickly out of the easy end.
 */
export const DEFAULT_INTENSITY = 0.15;

/**
 * Step sizes shrink as evidence accumulates — standard practice for staircase
 * procedures. Big early steps get a new player out of the warm-up zone and
 * into their band within a session or two; small later steps hold them there
 * without the difficulty lurching around.
 */
function stepScale(trialsSoFar: number): number {
  if (trialsSoFar < 15) return 3;
  if (trialsSoFar < 40) return 1.8;
  return 1;
}

/** Clamp helper — intensity never leaves the level it belongs to. */
function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/**
 * One staircase step. `intensity` is the current position within the level;
 * `trialsSoFar` is how many questions this player has answered at this level,
 * which sets how big the step is. Scaling both directions by the same amount
 * leaves the up/down ratio — and so the 85% convergence point — untouched.
 */
export function stepIntensity(
  intensity: number,
  correct: boolean,
  trialsSoFar: number = Infinity,
): number {
  const scale = stepScale(trialsSoFar);
  return clamp01(intensity + (correct ? STEP_HARDER : -STEP_EASIER) * scale);
}

/**
 * Replay a whole run of answers through the staircase. Used by tests and by
 * anything that needs to recompute a position from history.
 */
export function replayIntensity(start: number, answers: boolean[], trialsSoFar = Infinity): number {
  return answers.reduce(
    (i, correct, n) => stepIntensity(i, correct, trialsSoFar === Infinity ? Infinity : trialsSoFar + n),
    start,
  );
}

/**
 * Which way each knob has to move to make the exercise harder.
 *
 * The staircase cannot assume "toward the next level" means "harder". Levels
 * deliberately relax a knob when they introduce a new mechanic — one new thing
 * at a time — and study time grows with item count. Blending toward the next
 * level then hands the player the relaxation without the mechanic that paid
 * for it, so success made the exercise *easier* and the staircase ran away
 * instead of converging. On Wide Vision that inverted the whole measure: the
 * weakest simulated observer was given the shortest exposure and the sharpest
 * the longest.
 */
const HARDER_DIRECTION = {
  itemCount: 'higher',
  distractorCount: 'higher',
  studyMs: 'lower',
  parTimeMs: 'lower',
} as const;

type BlendKnob = keyof typeof HARDER_DIRECTION;

/** How far up the ladder to look for a level that is harder on a knob. */
const HARD_TARGET_LOOKAHEAD = 8;

/**
 * What "intensity 1" means for one knob at one level: the value from the next
 * level up the ladder that is genuinely harder on it.
 *
 * Skipping over levels that relax the knob is what keeps the scale honest —
 * Wide Vision level 4 runs 300 ms down toward level 6's 240 ms rather than up
 * toward level 5's eased 380 ms.
 *
 * Returns undefined when nothing above is harder, in which case the knob stays
 * put and the staircase tunes whatever else it can.
 */
export function hardTargetFor(
  progression: LevelProgression,
  level: number,
  knob: BlendKnob,
): number | undefined {
  const base = getLevel(progression, level)?.vector[knob];
  if (base == null) return undefined;
  const wantHigher = HARDER_DIRECTION[knob] === 'higher';

  for (let l = level + 1; l <= level + HARD_TARGET_LOOKAHEAD; l++) {
    const value = getLevel(progression, l)?.vector[knob];
    if (value == null) continue;
    if (wantHigher ? value > base : value < base) return value;
  }
  return undefined;
}

/**
 * Blend the continuous load knobs of two adjacent level vectors.
 *
 * `custom` is deliberately taken wholesale from `base`: it holds discrete
 * mechanics (recall direction, symbol pool, active rule set, which tables are
 * in play) and interpolating those would change the rules of the exercise
 * partway through a session.
 */
export function blendVectors(
  base: DifficultyVector,
  /** Per-knob "intensity 1" values — see hardTargetFor. */
  hardTargets: Partial<Record<BlendKnob, number>>,
  intensity: number,
): DifficultyVector {
  const t = clamp01(intensity);
  const lerp = (a: number | undefined, b: number | undefined): number | undefined => {
    if (a == null) return undefined;
    if (b == null) return a; // nothing harder above — hold this knob still
    return a + (b - a) * t;
  };
  const lerpInt = (a: number | undefined, b: number | undefined): number | undefined => {
    const v = lerp(a, b);
    return v == null ? undefined : Math.round(v);
  };

  return {
    ...base,
    itemCount: lerpInt(base.itemCount, hardTargets.itemCount),
    distractorCount: lerpInt(base.distractorCount, hardTargets.distractorCount),
    studyMs: lerp(base.studyMs, hardTargets.studyMs),
    parTimeMs: lerp(base.parTimeMs, hardTargets.parTimeMs),
    // Mechanics stay put — see the note above.
    custom: base.custom,
  };
}

/**
 * The vector to generate the next question with: the player's chosen level,
 * nudged toward the level above by however well they're doing right now.
 *
 * Returns `undefined` when the exercise has no progression or no level was
 * chosen, so legacy callers keep their existing behaviour untouched.
 */
export function adaptiveVectorFor(input: {
  progression: LevelProgression | undefined;
  level: number | undefined;
  intensity: number;
}): DifficultyVector | undefined {
  const { progression, level, intensity } = input;
  if (!progression || level == null) return undefined;
  const base = getLevel(progression, level)?.vector;
  if (!base) return undefined;
  const hardTargets: Partial<Record<BlendKnob, number>> = {};
  (Object.keys(HARDER_DIRECTION) as BlendKnob[]).forEach((knob) => {
    const target = hardTargetFor(progression, level, knob);
    if (target != null) hardTargets[knob] = target;
  });
  return blendVectors(base, hardTargets, intensity);
}

/**
 * Plain-language read on where a session sat.
 *
 * The 85% rule describes the difficulty that maximises *rate of learning while
 * acquiring* a skill. It is not a verdict on every session, and a clean sweep
 * is not automatically a problem:
 *
 *   - Early on, easy is correct. A first encounter with a level should be
 *     winnable; getting everything right builds the habit the app depends on.
 *   - Once something is genuinely learned, fluent 100% recall is the goal
 *     state, not a mis-pitch. Knowing every times table cold is the point.
 *
 * So a perfect run only reads as "outgrown" when the player has been at this
 * level long enough for it to mean something, and even then it's framed as a
 * promotion rather than a fault.
 */
export function describeChallenge(
  accuracy: number,
  context: { sessionsAtLevel?: number; atTopOfLadder?: boolean } = {},
): {
  band: 'settling-in' | 'too-easy' | 'sweet-spot' | 'too-hard' | 'mastered';
  label: string;
  detail: string;
} {
  const sessions = context.sessionsAtLevel ?? 0;
  const perfect = accuracy >= 0.999;

  if (perfect && context.atTopOfLadder) {
    return {
      band: 'mastered',
      label: 'Perfect recall',
      detail: 'Top of the ladder, clean sweep. This is what knowing it looks like.',
    };
  }

  if (accuracy >= 0.95 && sessions < 3) {
    return {
      band: 'settling-in',
      label: perfect ? 'Clean sweep' : 'Strong start',
      detail: 'A new level should feel winnable. It will step up as you settle in.',
    };
  }

  if (accuracy >= 0.95) {
    return {
      band: 'too-easy',
      label: "You've outgrown this",
      detail: 'Nothing left to trip over here — time to take on the next level.',
    };
  }

  if (accuracy < 0.65) {
    return {
      band: 'too-hard',
      label: 'Too steep',
      detail: 'Below about 65% there is more noise than signal. Easing this back.',
    };
  }

  return {
    band: 'sweet-spot',
    label: 'In the sweet spot',
    detail: 'Around 85% correct is where learning is fastest — right where you were.',
  };
}
