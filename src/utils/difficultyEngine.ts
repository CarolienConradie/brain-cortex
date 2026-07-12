import type { SessionRecord } from '../store/progressStore';
import { Difficulty, ExerciseType } from '../types';
import { PAR_TIMES_MS } from './scoringEngine';
import { getProgression } from './engines/progressions';
import { getLevel } from './engines/levelSpec';

// ─── Configuration ────────────────────────────────────────────────────────────

const WINDOW        = 5;     // sessions to assess for primary signal
const MIN_SESSIONS  = 3;     // minimum sessions before a promotion can trigger

// Promotion thresholds (current → harder)
const PROMOTE_ACCURACY   = 0.85;  // 85% correct
const PROMOTE_SPEED      = 0.35;  // answered 35%+ faster than par time
const PROMOTE_THRESHOLD  = 0.72;  // weighted readiness score needed

// Confidence gate. We require the Wilson lower bound on accuracy to sit above
// this floor before promoting — this stops a lucky 3-session streak from
// pushing a coin-flip player up a tier. See ADR-0003.
const PROMOTE_WILSON_FLOOR = 0.80;
// Approximate questions per session (used to convert per-session accuracy back
// into successes/trials for the Wilson calc). Real values range 5–15; a mid
// value keeps the interval width honest without over- or under-crediting.
const ASSUMED_QUESTIONS_PER_SESSION = 10;
// z-score for a one-sided 90% confidence lower bound. Chosen because we want
// to be *cautious* about promotion but not paralyse it.
const WILSON_Z = 1.2816;

// Demotion thresholds (current → easier)
const DEMOTE_ACCURACY    = 0.58;  // below 58% = clearly struggling
const DEMOTE_COMBINED_A  = 0.68;  // below 68% accuracy
const DEMOTE_COMBINED_S  = 0.12;  // AND below 12% speed ratio → demote

// Recency weight: the most recent session in the window gets weight 1, the
// second-most-recent 0.8, then 0.64, etc. Keeps a stale hot streak from
// blocking a demotion when the player has plainly stalled, and vice versa —
// a strong recent turnaround is felt before the trailing average catches up.
const RECENCY_DECAY = 0.8;

// Sessions with a clearly implausible response speed (near-zero) look like
// rage-tap or a paused/backgrounded app, not a real signal. Drop them from
// the promotion assessment so an accidental "answer everything wrong in 200ms"
// run doesn't force a demotion.
const MIN_PLAUSIBLE_AVG_RESPONSE_MS = 400;

// ─── Public types ─────────────────────────────────────────────────────────────

export interface PerformanceMetrics {
  sessionCount: number;      // sessions at current difficulty in the window
  totalSessions: number;     // all sessions analysed
  avgAccuracy: number;       // 0–1
  avgSpeedRatio: number;     // 0–1 (how far under par time, 1 = instant)
  consistency: number;       // 0–1 (1 = perfectly consistent)
  accuracyTrend: number;     // −1 to +1 (positive = improving)
  /** Wilson lower bound on accuracy at 90% confidence — used to gate promotion. */
  accuracyLowerBound: number;
}

export interface DifficultyAssessment {
  currentDifficulty: Difficulty;
  recommendedDifficulty: Difficulty;
  direction: 'up' | 'down' | 'maintain';
  readinessScore: number;    // 0–1, progress toward next promotion
  confidence: number;        // 0–1, reliability of the recommendation
  reasoning: string;         // terse data summary
  encouragement: string;     // motivating message shown to user
  metrics: PerformanceMetrics;
}

// ─── Private helpers ──────────────────────────────────────────────────────────

/**
 * Resolve the reference par time for a session. Prefers the per-(engine, level)
 * value authored in the level spec — Number Memory at "medium" is not the same
 * pace as Mental Math at "medium" — and falls back to the global per-difficulty
 * table for legacy sessions that predate the level system (`level` unset) or
 * for engines that haven't been level-migrated yet.
 */
function parForSession(rec: Pick<SessionRecord, 'exerciseType' | 'level' | 'difficulty'>): number {
  if (rec.level != null) {
    const progression = getProgression(rec.exerciseType as ExerciseType);
    const spec = progression && getLevel(progression, rec.level);
    if (spec?.vector.parTimeMs != null) return spec.vector.parTimeMs;
  }
  return PAR_TIMES_MS[rec.difficulty as Difficulty] ?? PAR_TIMES_MS.medium;
}

function speedRatioFor(
  avgResponseMs: number,
  rec: Pick<SessionRecord, 'exerciseType' | 'level' | 'difficulty'>,
): number {
  const par = parForSession(rec);
  return Math.max(0, Math.min(1, 1 - avgResponseMs / par));
}

function coefficientOfVariation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean === 0) return 0;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

/**
 * Wilson score interval lower bound for a binomial proportion. Given `k`
 * successes out of `n` trials at confidence z, returns the smallest true rate
 * consistent with what we saw. Handles n=0 by returning 0. See
 * https://en.wikipedia.org/wiki/Binomial_proportion_confidence_interval
 */
export function wilsonLowerBound(k: number, n: number, z: number = WILSON_Z): number {
  if (n <= 0) return 0;
  const p = k / n;
  const z2 = z * z;
  const centre = p + z2 / (2 * n);
  const halfWidth = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  const denom = 1 + z2 / n;
  return Math.max(0, (centre - halfWidth) / denom);
}

// Returns normalised slope in [−1, +1]; assumes accuracy is on 0–1 scale
function linearTrend(values: number[]): number {
  if (values.length < 2) return 0;
  const n = values.length;
  const xMean = (n - 1) / 2;
  const yMean = values.reduce((a, b) => a + b, 0) / n;
  const num = values.reduce((s, y, x) => s + (x - xMean) * (y - yMean), 0);
  const den = values.reduce((s, _, x) => s + (x - xMean) ** 2, 0);
  if (den === 0) return 0;
  // Normalise: a slope of ±0.04 per session ≈ ±1
  return Math.max(-1, Math.min(1, (num / den) / 0.04));
}

const DIFFICULTY_ORDER: Difficulty[] = ['beginner', 'easy', 'medium', 'hard'];
const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: 'Beginner', easy: 'Easy', medium: 'Medium', hard: 'Hard',
};

// ─── Core engine ──────────────────────────────────────────────────────────────

export function assessDifficulty(
  history: SessionRecord[],
  currentDifficulty: Difficulty,
): DifficultyAssessment {
  const currentIdx = DIFFICULTY_ORDER.indexOf(currentDifficulty);

  // Filter to sessions at this difficulty within the window, dropping
  // implausibly-fast sessions (see MIN_PLAUSIBLE_AVG_RESPONSE_MS).
  const relevant = history
    .filter((s) => s.difficulty === currentDifficulty)
    .filter((s) => s.avgResponseTimeMs >= MIN_PLAUSIBLE_AVG_RESPONSE_MS)
    .slice(-WINDOW);

  const sessionCount = relevant.length;

  // Recency weights: [w^(n-1), ..., w^1, w^0]. Oldest gets the smallest weight,
  // newest gets 1. Normalised so they sum to `sessionCount` — that way the
  // weighted average has the same scale as an unweighted average and the
  // downstream thresholds don't need re-tuning.
  const rawWeights = relevant.map((_, i) => RECENCY_DECAY ** (sessionCount - 1 - i));
  const weightSum = rawWeights.reduce((a, b) => a + b, 0);
  const weights = weightSum > 0
    ? rawWeights.map((w) => (w / weightSum) * sessionCount)
    : rawWeights;

  // ── Metrics ────────────────────────────────────────────────────────────────
  // Recency-weighted averages: recent sessions matter more. See RECENCY_DECAY.
  const avgAccuracy =
    sessionCount > 0
      ? relevant.reduce((s, r, i) => s + r.accuracy * weights[i], 0) / sessionCount
      : 0;

  const avgSpeedRatio =
    sessionCount > 0
      ? relevant.reduce(
          (s, r, i) => s + speedRatioFor(r.avgResponseTimeMs, r) * weights[i],
          0,
        ) / sessionCount
      : 0;

  const cv = coefficientOfVariation(relevant.map((r) => r.accuracy));
  const consistency = Math.max(0, 1 - cv);
  const accuracyTrend = linearTrend(history.slice(-WINDOW).map((r) => r.accuracy));

  // Aggregate over the window as a single binomial sample so the Wilson gate
  // scales with evidence: 2 sessions has a wide interval, 5 has a tight one.
  const trials = sessionCount * ASSUMED_QUESTIONS_PER_SESSION;
  // Recency-weighted successes: same weights as the accuracy average, so the
  // Wilson gate reflects "how the player is trending", not "how they used to
  // look". Kept continuous — rounding per-session can round *up* a borderline
  // 0.85 to a value that clears the gate by accident.
  const successes = relevant.reduce(
    (s, r, i) => s + r.accuracy * ASSUMED_QUESTIONS_PER_SESSION * weights[i],
    0,
  );
  const accuracyLowerBound = wilsonLowerBound(successes, trials);

  const metrics: PerformanceMetrics = {
    sessionCount,
    totalSessions: history.length,
    avgAccuracy,
    avgSpeedRatio,
    consistency,
    accuracyTrend,
    accuracyLowerBound,
  };

  // ── Insufficient data ──────────────────────────────────────────────────────
  if (sessionCount < 2) {
    const needed = Math.max(0, 2 - sessionCount);
    return {
      currentDifficulty,
      recommendedDifficulty: currentDifficulty,
      direction: 'maintain',
      readinessScore: 0,
      confidence: 0,
      reasoning: sessionCount === 0
        ? `No sessions yet at ${DIFFICULTY_LABELS[currentDifficulty]}.`
        : `${sessionCount} session so far — need ${needed} more to calibrate.`,
      encouragement: `Play ${needed + 1} session${needed !== 0 ? 's' : ''} at this difficulty to unlock adaptive tracking 🎯`,
      metrics: { ...metrics, accuracyLowerBound: 0 },
    };
  }

  // ── Readiness score for promotion ──────────────────────────────────────────
  // Weighted: accuracy 50%, speed 30%, consistency 20%
  const accuracyScore = Math.min(1, avgAccuracy / PROMOTE_ACCURACY);
  const speedScore    = Math.min(1, avgSpeedRatio / PROMOTE_SPEED);
  const readinessScore = accuracyScore * 0.50 + speedScore * 0.30 + consistency * 0.20;

  // ── Direction logic ────────────────────────────────────────────────────────
  const canPromote = currentIdx < DIFFICULTY_ORDER.length - 1;
  const canDemote  = currentIdx > 0;

  // Progressing out of Beginner is intentionally quick (fast early momentum).
  const minToPromote = currentDifficulty === 'beginner' ? 2 : MIN_SESSIONS;
  const shouldPromote =
    canPromote &&
    sessionCount >= minToPromote &&
    readinessScore >= PROMOTE_THRESHOLD &&
    avgAccuracy >= PROMOTE_ACCURACY &&
    // Confidence gate: even at 85%+ point-estimate accuracy, don't promote if
    // the evidence is too thin (small window ⇒ wide Wilson interval).
    accuracyLowerBound >= PROMOTE_WILSON_FLOOR;

  const shouldDemote =
    canDemote &&
    sessionCount >= 2 &&
    (avgAccuracy < DEMOTE_ACCURACY ||
      (avgAccuracy < DEMOTE_COMBINED_A && avgSpeedRatio < DEMOTE_COMBINED_S));

  let recommendedDifficulty: Difficulty = currentDifficulty;
  let direction: 'up' | 'down' | 'maintain' = 'maintain';

  if (shouldPromote) {
    recommendedDifficulty = DIFFICULTY_ORDER[currentIdx + 1];
    direction = 'up';
  } else if (shouldDemote) {
    recommendedDifficulty = DIFFICULTY_ORDER[currentIdx - 1];
    direction = 'down';
  }

  const confidence = Math.min(1, sessionCount / WINDOW);
  const nextLabel   = canPromote ? DIFFICULTY_LABELS[DIFFICULTY_ORDER[currentIdx + 1]] : null;
  const prevLabel   = canDemote  ? DIFFICULTY_LABELS[DIFFICULTY_ORDER[currentIdx - 1]] : null;
  const accPct      = Math.round(avgAccuracy * 100);
  const spdPct      = Math.round(avgSpeedRatio * 100);
  const rdnPct      = Math.round(readinessScore * 100);

  // ── Reasoning & encouragement ──────────────────────────────────────────────
  let reasoning: string;
  let encouragement: string;

  if (direction === 'up') {
    reasoning = `${accPct}% accuracy, ${spdPct}% speed — you've mastered ${DIFFICULTY_LABELS[currentDifficulty]}.`;
    encouragement = `Time for ${nextLabel}! You've earned it 🔥`;
  } else if (direction === 'down') {
    reasoning = `${accPct}% accuracy at ${DIFFICULTY_LABELS[currentDifficulty]} — let's build more consistency.`;
    encouragement = `${prevLabel} will rebuild your momentum 🌱`;
  } else if (readinessScore >= 0.85 && canPromote) {
    reasoning = `${accPct}% accuracy — almost ready for the next level!`;
    encouragement = `One more strong session could unlock ${nextLabel}! ⭐`;
  } else if (readinessScore >= 0.55 && canPromote) {
    reasoning = `${accPct}% accuracy · ${spdPct}% speed · ${rdnPct}% readiness.`;
    encouragement = accuracyTrend > 0.15
      ? `You're trending up — keep that momentum! 📈`
      : `Consistency is building. Focus on speed next 💪`;
  } else if (readinessScore >= 0.30) {
    reasoning = `${accPct}% accuracy — you're finding your groove at ${DIFFICULTY_LABELS[currentDifficulty]}.`;
    encouragement = accuracyTrend > 0
      ? `Accuracy improving — you're on the right track 🧠`
      : `Aim for 85% accuracy to unlock ${nextLabel ?? 'the next level'}`;
  } else {
    reasoning = `${accPct}% accuracy — this difficulty is a good challenge.`;
    encouragement = accuracyTrend > 0.1
      ? `You're improving — keep pushing! 📈`
      : `Focus on getting each answer right before going fast 🎯`;
  }

  return {
    currentDifficulty,
    recommendedDifficulty,
    direction,
    readinessScore,
    confidence,
    reasoning,
    encouragement,
    metrics,
  };
}

// ─── Within-session adaptive difficulty (real-time CAT) ───────────────────────

const SESSION_WINDOW = 3; // questions of recent history to react to

/**
 * Computerised-adaptive-testing step: given the current live difficulty and the
 * correctness of recent answers (since the last change), decide whether to step
 * up, down, or hold. Steered to keep the player in flow (challenge ≈ skill):
 *   - 3/3 recent correct → step up
 *   - ≤1/3 recent correct → step down
 * Caller resets the window after a step so changes can't fire every question.
 */
export function stepWithinSession(current: Difficulty, recentCorrect: boolean[]): Difficulty {
  if (recentCorrect.length < SESSION_WINDOW) return current;
  const idx = DIFFICULTY_ORDER.indexOf(current);
  const last = recentCorrect.slice(-SESSION_WINDOW);
  const correct = last.filter(Boolean).length;
  if (correct === SESSION_WINDOW && idx < DIFFICULTY_ORDER.length - 1) return DIFFICULTY_ORDER[idx + 1];
  if (correct <= 1 && idx > 0) return DIFFICULTY_ORDER[idx - 1];
  return current;
}

// Convenience wrapper — returns just the recommended difficulty
export function getAdaptiveDifficulty(
  history: SessionRecord[],
  currentAdaptive: Difficulty,
): Difficulty {
  if (history.length === 0) return currentAdaptive;
  return assessDifficulty(history, currentAdaptive).recommendedDifficulty;
}
