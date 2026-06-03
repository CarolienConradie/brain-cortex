import { Difficulty, ExerciseType, QuestionResult, SessionResult } from '../types';

export const TIME_LIMITS_MS: Record<Difficulty, number> = {
  beginner: 13_000,
  easy:     10_000,
  medium:    8_000,
  hard:      6_000,
};

const BASE_SCORE = 100;
const MAX_TIME_BONUS = 60;
const STREAK_INCREMENT = 0.1;
const MAX_STREAK_MULTIPLIER = 2.0;

/**
 * Points for a single question.
 * - Correct answer: base + time bonus, scaled by streak multiplier.
 * - Wrong / timed out: 0.
 */
export function scoreQuestion(
  isCorrect: boolean,
  responseTimeMs: number,
  timeLimitMs: number,
  currentStreak: number
): number {
  if (!isCorrect) return 0;
  const timeRatio = Math.max(0, 1 - responseTimeMs / timeLimitMs);
  const timeBonus = Math.round(MAX_TIME_BONUS * timeRatio);
  const streakMultiplier = Math.min(
    MAX_STREAK_MULTIPLIER,
    1 + Math.floor(currentStreak / 3) * STREAK_INCREMENT
  );
  return Math.round((BASE_SCORE + timeBonus) * streakMultiplier);
}

/** XP earned from a completed session. */
export function calculateXP(
  totalScore: number,
  accuracy: number,
  difficulty: Difficulty
): number {
  const difficultyBonus: Record<Difficulty, number> = { beginner: 0.9, easy: 1, medium: 1.3, hard: 1.7 };
  const base = Math.round(totalScore / 6);
  const accuracyBonus = Math.round(accuracy * 40);
  return Math.round((base + accuracyBonus) * difficultyBonus[difficulty]);
}

/** Build a full SessionResult from collected question results. */
export function buildSessionResult(
  results: QuestionResult[],
  exerciseType: ExerciseType,
  difficulty: Difficulty,
  sessionStartMs: number
): SessionResult {
  const correct = results.filter((r) => r.isCorrect).length;
  const accuracy = results.length > 0 ? correct / results.length : 0;
  const totalScore = results.reduce((sum, r) => sum + r.pointsEarned, 0);
  const avgResponseTimeMs =
    results.length > 0
      ? Math.round(results.reduce((sum, r) => sum + r.responseTimeMs, 0) / results.length)
      : 0;
  const totalDurationMs = Date.now() - sessionStartMs;
  const xpEarned = calculateXP(totalScore, accuracy, difficulty);

  return {
    exerciseType,
    difficulty,
    questions: results,
    totalScore,
    accuracy,
    avgResponseTimeMs,
    totalDurationMs,
    xpEarned,
    completedAt: new Date().toISOString(),
  };
}

/**
 * Score needed for an 'S' grade, scaled by difficulty. Easier tiers allow more
 * time (and thus higher time bonuses), so they require a higher score for 'S' —
 * keeping 'S' a consistent marker of an excellent session at every level.
 */
const SCORE_FOR_S: Record<Difficulty, number> = {
  beginner: 1600,
  easy:     1450,
  medium:   1300,
  hard:     1150,
};

/** Letter grade for a session. */
export function gradeSession(
  accuracy: number,
  totalScore: number,
  difficulty: Difficulty = 'medium'
): string {
  if (accuracy >= 0.95 && totalScore >= SCORE_FOR_S[difficulty]) return 'S';
  if (accuracy >= 0.9) return 'A';
  if (accuracy >= 0.75) return 'B';
  if (accuracy >= 0.6)  return 'C';
  return 'D';
}
