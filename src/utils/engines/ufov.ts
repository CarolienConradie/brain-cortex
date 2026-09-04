import { Difficulty, ExerciseQuestion } from '../../types';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

/**
 * Useful Field of View — divided and selective visual attention.
 *
 * This is the one cognitive-training paradigm with durable, real-world
 * transfer behind it. In the ACTIVE trial (Rebok et al., 2014, n = 2,832),
 * speed-of-processing training built on this task held an effect size of 0.66
 * at ten years, and trained participants reported less difficulty with
 * everyday activities than controls. Working-memory and reasoning drills
 * showed nothing comparable.
 *
 * What makes it that task rather than "a fast quiz":
 *
 *   1. BRIEF EXPOSURE. The display is shown for a controlled number of
 *      milliseconds — as little as one or two frames at the top levels.
 *   2. A MASK. A patterned field replaces the stimulus immediately afterward,
 *      which stops the visual system from reading the afterimage at leisure.
 *      Without the mask, exposure duration stops meaning anything.
 *   3. DIVIDED ATTENTION. You identify a target at fixation *and* localise a
 *      second one in the periphery from the same glance.
 *   4. SELECTIVE ATTENTION. At higher levels the peripheral target sits in a
 *      field of distractors, so it has to be picked out rather than just seen.
 *
 * Difficulty is carried almost entirely by exposure time, which is exactly the
 * knob the session staircase already tunes (`vector.studyMs`). That makes this
 * engine a natural fit for the 85% band: the app converges on each player's
 * own perceptual threshold.
 */

/** Fixation cross shown before every trial, so the eye starts at centre. */
export const FIXATION_MS = 600;

/** Mask duration after the stimulus. Long enough to wipe the afterimage. */
export const MASK_MS = 350;

/** The two central targets. Deliberately similar in size and silhouette. */
export const CENTRE_TARGETS = ['car', 'truck'] as const;
export type CentreTarget = (typeof CENTRE_TARGETS)[number];

/** Eight radial positions, clockwise from straight up. */
export const SPOKES = 8;

export const SPOKE_LABELS = [
  'up', 'upper right', 'right', 'lower right',
  'down', 'lower left', 'left', 'upper left',
] as const;

export interface UfovDistractor {
  /** Spoke index 0–7. */
  angle: number;
  /** Distance from centre as a fraction of the display radius. */
  radius: number;
}

const ri = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

const EXPOSURE: Record<Difficulty, number> = {
  beginner: 500, easy: 380, medium: 260, hard: 180,
};

const PAR_TIMES: Record<Difficulty, number> = {
  beginner: 9_000, easy: 8_000, medium: 7_000, hard: 6_000,
};

function resolveSpec(difficulty: Difficulty, vector: DifficultyVector | undefined) {
  const custom = vector?.custom ?? {};
  return {
    // The staircase tunes this. Floor at 60ms — below ~4 frames the display
    // may not survive a render pass, and the task stops being measurable.
    exposureMs: Math.max(60, Math.round(vector?.studyMs ?? EXPOSURE[difficulty])),
    parTimeMs: vector?.parTimeMs ?? PAR_TIMES[difficulty],
    /** Whether a peripheral target appears at all (UFOV subtest 1 vs 2). */
    peripheral: custom.peripheral !== false,
    /** How far out the peripheral target sits, 0–1 of the display radius. */
    eccentricity: typeof custom.eccentricity === 'number' ? custom.eccentricity : 0.55,
    /** Distractor count — UFOV subtest 3, selective attention. */
    distractorCount: vector?.distractorCount ?? 0,
  };
}

function makeDistractors(count: number, avoid: number | null, eccentricity: number): UfovDistractor[] {
  const out: UfovDistractor[] = [];
  for (let i = 0; i < count; i++) {
    // Spread across every spoke and a band of radii, so the peripheral target
    // can't be found just by looking where the clutter isn't.
    let angle = ri(0, SPOKES - 1);
    let guard = 0;
    // Keep the target's own spoke clear at its own radius, so the two never
    // overlap — but allow distractors on that spoke further in or out.
    while (avoid != null && angle === avoid && guard++ < 4) angle = ri(0, SPOKES - 1);
    const radius = Math.round((0.25 + Math.random() * 0.7) * 100) / 100;
    out.push({ angle, radius });
  }
  return out;
}

function makeQuestion(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const spec = resolveSpec(difficulty, vector);
  const centre = CENTRE_TARGETS[ri(0, CENTRE_TARGETS.length - 1)];
  const peripheral = spec.peripheral ? ri(0, SPOKES - 1) : null;

  return {
    id: `ufov_${Date.now()}_${ri(0, 99999)}`,
    prompt: peripheral == null
      ? 'What was in the middle?'
      : 'What was in the middle, and where was the other one?',
    displayText: '',
    interaction: 'ufov',
    payload: {
      centre,
      peripheral,
      eccentricity: spec.eccentricity,
      distractors: makeDistractors(spec.distractorCount, peripheral, spec.eccentricity),
      exposureMs: spec.exposureMs,
    },
  };
}

/** The answer string for a question: "car" or "car,3". */
export function expectedAnswer(question: ExerciseQuestion): string {
  const centre = String(question.payload?.centre ?? '');
  const peripheral = question.payload?.peripheral;
  return peripheral == null ? centre : `${centre},${peripheral}`;
}

function humanize(answer: string): string {
  const [centre, spoke] = answer.split(',');
  const name = centre === 'truck' ? 'Truck' : centre === 'car' ? 'Car' : centre;
  if (spoke == null || spoke === '') return name;
  const idx = Number(spoke);
  return `${name}, ${SPOKE_LABELS[idx] ?? spoke}`;
}

/**
 * Below this accuracy no threshold has been established, however fast a flash
 * the player happened to get right. Guessing alone scores 50% on the central
 * task and 6% when a direction is also required.
 */
const THRESHOLD_MIN_ACCURACY = 0.65;

/**
 * The exposure this player is actually operating at, in ms.
 *
 * This is the measure the whole paradigm exists to produce — a Useful Field of
 * View result is a *threshold*, not a score. Accuracy alone can't say it:
 * 80% at 500 ms and 80% at 160 ms are wildly different performances, and the
 * staircase means one session spans several exposures.
 *
 * It was the *briefest* exposure answered correctly, which a simulated
 * observer showed to be badly biased: the central task is a two-way choice, so
 * you are right half the time having seen nothing at all. An observer sitting
 * at 28% accuracy was still credited with a 237 ms threshold, picked up from
 * whichever short flash they happened to guess. The median of correct answers
 * ignores that tail.
 *
 * Returns null when no threshold was established — nothing answered correctly,
 * or accuracy low enough that the number would be describing luck. Saying so
 * is better than reporting a figure that means nothing.
 */
export function ufovThresholdMs(
  questions: { isCorrect: boolean; exposureMs?: number }[],
): number | null {
  const timed = questions.filter((q) => typeof q.exposureMs === 'number');
  if (timed.length === 0) return null;

  const correct = timed.filter((q) => q.isCorrect);
  if (correct.length === 0) return null;
  if (correct.length / timed.length < THRESHOLD_MIN_ACCURACY) return null;

  const sorted = correct.map((q) => q.exposureMs as number).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * One threshold per session, oldest first — the trend that matters for this
 * exercise.
 *
 * Speed-of-processing training is the one paradigm with durable real-world
 * transfer behind it, and what improves is the threshold: the briefest display
 * you can still read. A single session's number says little on its own, so
 * this is the series worth plotting.
 *
 * Sessions where nothing was cleared are dropped rather than plotted as zero —
 * a failed session establishes no threshold, and a zero would read as a
 * spectacular result.
 */
export function ufovThresholdSeries(
  sessions: {
    exerciseType?: string;
    completedAt: string;
    questions: { isCorrect: boolean; exposureMs?: number; exerciseType?: string }[];
  }[],
): { completedAt: string; thresholdMs: number }[] {
  return sessions
    .map((s) => {
      // Marathon sessions mix engines, so filter to the UFOV questions rather
      // than relying on the session's own type.
      const ufovQuestions = s.questions.filter((q) => typeof q.exposureMs === 'number');
      const threshold = ufovThresholdMs(ufovQuestions);
      return threshold == null ? null : { completedAt: s.completedAt, thresholdMs: threshold };
    })
    .filter((p): p is { completedAt: string; thresholdMs: number } => p !== null)
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
}

/** Plain-language sense of scale for an exposure time. */
export function describeExposure(ms: number): string {
  if (ms <= 200) return 'Faster than a blink';
  if (ms <= 350) return 'About as long as a blink';
  if (ms <= 600) return 'Around half a second';
  return 'A comfortable look';
}

export const ufovEngine: ExerciseEngine = {
  meta: {
    type: 'ufov',
    title: 'Wide Vision',
    description: 'Catch what is in front of you and off to the side — in a single glance.',
    icon: '👁️',
    domain: 'attention',
    category: 'focus',
    interaction: 'ufov',
  },

  generate(difficulty, count, vector) {
    return Array.from({ length: count }, () => makeQuestion(difficulty, vector));
  },

  generateOne(difficulty, vector) {
    return makeQuestion(difficulty, vector);
  },

  parTimeMs(difficulty, vector) {
    return vector?.parTimeMs ?? PAR_TIMES[difficulty];
  },

  /**
   * Total time the display owns before the player answers: fixation, then the
   * brief stimulus, then the mask. The screen runs one timer for the whole
   * span; the display component sequences the three parts itself.
   */
  studyDurationMs(difficulty, vector) {
    return FIXATION_MS + resolveSpec(difficulty, vector).exposureMs + MASK_MS;
  },

  isCorrect(question, rawAnswer) {
    return rawAnswer === expectedAnswer(question);
  },

  correctAnswerLabel(question) {
    return humanize(expectedAnswer(question));
  },

  formatUserAnswer(rawAnswer) {
    return humanize(rawAnswer);
  },
};
