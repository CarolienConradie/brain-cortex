import type { SessionRecord } from '../store/progressStore';
import { Difficulty } from '../types';
import { TIME_LIMITS_MS } from './scoringEngine';

// ─── Configuration ────────────────────────────────────────────────────────────

const WINDOW        = 5;     // sessions to assess for primary signal
const MIN_SESSIONS  = 3;     // minimum sessions before a promotion can trigger

// Promotion thresholds (current → harder)
const PROMOTE_ACCURACY   = 0.85;  // 85% correct
const PROMOTE_SPEED      = 0.35;  // answered with 35%+ of time remaining
const PROMOTE_THRESHOLD  = 0.72;  // weighted readiness score needed

// Demotion thresholds (current → easier)
const DEMOTE_ACCURACY    = 0.58;  // below 58% = clearly struggling
const DEMOTE_COMBINED_A  = 0.68;  // below 68% accuracy
const DEMOTE_COMBINED_S  = 0.12;  // AND below 12% speed ratio → demote

// ─── Public types ─────────────────────────────────────────────────────────────

export interface PerformanceMetrics {
  sessionCount: number;      // sessions at current difficulty in the window
  totalSessions: number;     // all sessions analysed
  avgAccuracy: number;       // 0–1
  avgSpeedRatio: number;     // 0–1 (fraction of time limit remaining)
  consistency: number;       // 0–1 (1 = perfectly consistent)
  accuracyTrend: number;     // −1 to +1 (positive = improving)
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

function speedRatioFor(avgResponseMs: number, difficulty: Difficulty): number {
  const limit = TIME_LIMITS_MS[difficulty];
  return Math.max(0, Math.min(1, 1 - avgResponseMs / limit));
}

function coefficientOfVariation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean === 0) return 0;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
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

  // Filter to sessions at this difficulty within the window
  const relevant = history
    .filter((s) => s.difficulty === currentDifficulty)
    .slice(-WINDOW);

  const sessionCount = relevant.length;

  // ── Metrics ────────────────────────────────────────────────────────────────
  const avgAccuracy =
    sessionCount > 0
      ? relevant.reduce((s, r) => s + r.accuracy, 0) / sessionCount
      : 0;

  const avgSpeedRatio =
    sessionCount > 0
      ? relevant.reduce((s, r) => s + speedRatioFor(r.avgResponseTimeMs, currentDifficulty), 0) /
        sessionCount
      : 0;

  const cv = coefficientOfVariation(relevant.map((r) => r.accuracy));
  const consistency = Math.max(0, 1 - cv);
  const accuracyTrend = linearTrend(history.slice(-WINDOW).map((r) => r.accuracy));

  const metrics: PerformanceMetrics = {
    sessionCount,
    totalSessions: history.length,
    avgAccuracy,
    avgSpeedRatio,
    consistency,
    accuracyTrend,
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
      metrics,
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
    avgAccuracy >= PROMOTE_ACCURACY;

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
