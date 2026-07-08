import { assessDifficulty, getAdaptiveDifficulty, stepWithinSession, wilsonLowerBound } from '../difficultyEngine';
import type { SessionRecord } from '../../store/progressStore';
import type { CognitiveDomain, Difficulty } from '../../types';

const mkRec = (
  difficulty: Difficulty,
  accuracy: number,
  avgResponseTimeMs = 2000,
  domain: CognitiveDomain = 'speed'
): SessionRecord => ({
  date: '2026-06-01',
  exerciseType: 'multiplication',
  domain,
  accuracy,
  avgResponseTimeMs,
  totalScore: 1000,
  xpEarned: 100,
  difficulty,
  completedAt: '2026-06-01T00:00:00Z',
});

describe('assessDifficulty', () => {
  it('maintains and reports zero confidence with insufficient data', () => {
    const a = assessDifficulty([mkRec('medium', 1)], 'medium');
    expect(a.direction).toBe('maintain');
    expect(a.recommendedDifficulty).toBe('medium');
    expect(a.confidence).toBe(0);
  });

  it('promotes after 3 strong sessions', () => {
    const hist = [mkRec('easy', 1), mkRec('easy', 1), mkRec('easy', 1)];
    const a = assessDifficulty(hist, 'easy');
    expect(a.direction).toBe('up');
    expect(a.recommendedDifficulty).toBe('medium');
  });

  it('does NOT promote after only 2 strong sessions at easy', () => {
    const a = assessDifficulty([mkRec('easy', 1), mkRec('easy', 1)], 'easy');
    expect(a.direction).toBe('maintain');
  });

  it('promotes out of beginner after just 2 sessions (fast early momentum)', () => {
    const a = assessDifficulty([mkRec('beginner', 1), mkRec('beginner', 1)], 'beginner');
    expect(a.direction).toBe('up');
    expect(a.recommendedDifficulty).toBe('easy');
  });

  it('demotes when accuracy is poor', () => {
    const a = assessDifficulty([mkRec('medium', 0.3), mkRec('medium', 0.3)], 'medium');
    expect(a.direction).toBe('down');
    expect(a.recommendedDifficulty).toBe('easy');
  });

  it('never recommends below beginner', () => {
    const a = assessDifficulty([mkRec('beginner', 0.2), mkRec('beginner', 0.2)], 'beginner');
    expect(a.recommendedDifficulty).toBe('beginner');
  });
});

describe('getAdaptiveDifficulty', () => {
  it('returns the current level when there is no history', () => {
    expect(getAdaptiveDifficulty([], 'medium')).toBe('medium');
  });

  it('returns the promoted level after strong sessions', () => {
    const hist = [mkRec('easy', 1), mkRec('easy', 1), mkRec('easy', 1)];
    expect(getAdaptiveDifficulty(hist, 'easy')).toBe('medium');
  });
});

describe('wilsonLowerBound', () => {
  it('returns 0 for zero trials', () => {
    expect(wilsonLowerBound(0, 0)).toBe(0);
  });

  it('is well below the point estimate at small n', () => {
    // 3/3 correct — point estimate 1.0, but with n=3 the lower bound is far below.
    const lb = wilsonLowerBound(3, 3);
    expect(lb).toBeLessThan(0.75);
  });

  it('tightens toward the point estimate as n grows', () => {
    const lbSmall = wilsonLowerBound(9, 10);
    const lbLarge = wilsonLowerBound(90, 100);
    expect(lbLarge).toBeGreaterThan(lbSmall);
  });
});

describe('promotion Wilson gate', () => {
  it('does NOT promote on 3 sessions of exactly 85% accuracy — evidence too thin', () => {
    // 3×0.85×10 = ~26 successes / 30 trials. Wilson lower bound ≈ 0.70, below the 0.75 floor.
    const hist = [mkRec('easy', 0.85), mkRec('easy', 0.85), mkRec('easy', 0.85)];
    const a = assessDifficulty(hist, 'easy');
    expect(a.direction).toBe('maintain');
  });

  it('DOES promote on 5 sessions of 90% accuracy — Wilson clears the floor', () => {
    const hist = Array.from({ length: 5 }, () => mkRec('easy', 0.9));
    const a = assessDifficulty(hist, 'easy');
    expect(a.direction).toBe('up');
  });

  it('exposes accuracyLowerBound in metrics', () => {
    const hist = [mkRec('medium', 0.9), mkRec('medium', 0.9), mkRec('medium', 0.9)];
    const a = assessDifficulty(hist, 'medium');
    expect(a.metrics.accuracyLowerBound).toBeGreaterThan(0);
    expect(a.metrics.accuracyLowerBound).toBeLessThan(a.metrics.avgAccuracy);
  });
});

describe('stepWithinSession', () => {
  it('holds until there are at least 3 recent answers', () => {
    expect(stepWithinSession('easy', [true, true])).toBe('easy');
  });

  it('steps up after 3/3 correct', () => {
    expect(stepWithinSession('easy', [true, true, true])).toBe('medium');
    expect(stepWithinSession('beginner', [true, true, true])).toBe('easy');
  });

  it('steps down after ≤1/3 correct', () => {
    expect(stepWithinSession('medium', [false, false, true])).toBe('easy');
  });

  it('holds on a mixed window (2/3)', () => {
    expect(stepWithinSession('medium', [true, true, false])).toBe('medium');
  });

  it('cannot step past the ends of the ladder', () => {
    expect(stepWithinSession('hard', [true, true, true])).toBe('hard');
    expect(stepWithinSession('beginner', [false, false, false])).toBe('beginner');
  });
});
