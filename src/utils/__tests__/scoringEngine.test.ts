import {
  scoreQuestion,
  calculateXP,
  buildSessionResult,
  gradeSession,
  PAR_TIMES_MS,
} from '../scoringEngine';
import type { QuestionResult } from '../../types';

describe('scoreQuestion', () => {
  it('returns 0 for a wrong answer', () => {
    expect(scoreQuestion(false, 1000, 10000, 5)).toBe(0);
  });

  it('awards base + full speed bonus for an instant correct answer', () => {
    expect(scoreQuestion(true, 0, 10000, 0)).toBe(180); // 100 base + 80 speed bonus, ×1
  });

  it('rewards faster answers with more points', () => {
    expect(scoreQuestion(true, 1000, 10000, 0)).toBeGreaterThan(scoreQuestion(true, 9000, 10000, 0));
  });

  it('applies the streak multiplier, capped at 2×', () => {
    expect(scoreQuestion(true, 0, 10000, 30)).toBe(360); // 180 × 2.0 (capped)
  });

  it('still awards the full base (no penalty) for a correct answer slower than par', () => {
    expect(scoreQuestion(true, 20000, 10000, 0)).toBe(100); // base only, no speed bonus
  });
});

describe('calculateXP', () => {
  it('scales up with difficulty', () => {
    expect(calculateXP(600, 1, 'hard')).toBeGreaterThan(calculateXP(600, 1, 'easy'));
  });

  it('gives beginner slightly less than easy', () => {
    expect(calculateXP(600, 1, 'beginner')).toBeLessThan(calculateXP(600, 1, 'easy'));
  });
});

describe('gradeSession', () => {
  const ACC = 0.96;

  it('requires both high accuracy and the score threshold for S', () => {
    expect(gradeSession(0.94, 99999, 'medium')).not.toBe('S');
  });

  it('uses a higher S score bar for easier tiers', () => {
    expect(gradeSession(ACC, 1500, 'medium')).toBe('S');     // ≥ 1300
    expect(gradeSession(ACC, 1500, 'beginner')).not.toBe('S'); // needs ≥ 1600
  });

  it('keeps S reachable at hard with a lower score', () => {
    expect(gradeSession(ACC, 1200, 'hard')).toBe('S'); // ≥ 1150
  });

  it('falls back to accuracy-based letter grades', () => {
    expect(gradeSession(0.92, 0, 'medium')).toBe('A');
    expect(gradeSession(0.8, 0, 'medium')).toBe('B');
    expect(gradeSession(0.65, 0, 'medium')).toBe('C');
    expect(gradeSession(0.3, 0, 'medium')).toBe('D');
  });
});

describe('buildSessionResult', () => {
  const mk = (isCorrect: boolean, pointsEarned: number, responseTimeMs: number): QuestionResult => ({
    question: { id: 'q', displayText: 'x' },
    exerciseType: 'mental-math',
    userAnswerLabel: '1',
    correctAnswerLabel: '1',
    isCorrect,
    responseTimeMs,
    pointsEarned,
    parTimeMs: 10000,
    difficulty: 'medium',
  });

  it('aggregates accuracy, score and avg response, and stamps the type', () => {
    const res = buildSessionResult(
      [mk(true, 100, 1000), mk(false, 0, 2000)],
      'pattern',
      'hard',
      { startedAtMs: 1_000, finishedAtMs: 6_000 },
    );
    expect(res.exerciseType).toBe('pattern');
    expect(res.difficulty).toBe('hard');
    expect(res.accuracy).toBe(0.5);
    expect(res.totalScore).toBe(100);
    expect(res.avgResponseTimeMs).toBe(1500);
    expect(res.totalDurationMs).toBe(5000);
    expect(res.completedAt).toBe(new Date(6_000).toISOString());
  });

  it('handles an empty session safely', () => {
    const res = buildSessionResult([], 'multiplication', 'easy', { startedAtMs: 0, finishedAtMs: 0 });
    expect(res.accuracy).toBe(0);
    expect(res.totalScore).toBe(0);
    expect(res.avgResponseTimeMs).toBe(0);
  });
});

describe('PAR_TIMES_MS', () => {
  it('gives a more generous par time at easier difficulties', () => {
    expect(PAR_TIMES_MS.beginner).toBeGreaterThan(PAR_TIMES_MS.easy);
    expect(PAR_TIMES_MS.easy).toBeGreaterThan(PAR_TIMES_MS.medium);
    expect(PAR_TIMES_MS.medium).toBeGreaterThan(PAR_TIMES_MS.hard);
  });
});
