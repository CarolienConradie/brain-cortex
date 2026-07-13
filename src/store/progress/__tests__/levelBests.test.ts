import { applyLevelBest } from '../levelBests';
import type { LevelBest } from '../../progressStore';
import type { SessionResult } from '../../../types';

const mkResult = (overrides: Partial<SessionResult> = {}): SessionResult => ({
  exerciseType: 'memory-sequence',
  difficulty: 'medium',
  questions: [],
  totalScore: 500,
  accuracy: 0.85,
  avgResponseTimeMs: 3000,
  totalDurationMs: 60000,
  xpEarned: 100,
  completedAt: '2026-06-10T12:00:00Z',
  level: 3,
  ...overrides,
});

const mkPrevBest = (overrides: Partial<LevelBest> = {}): LevelBest => ({
  bestScore: 400,
  bestAccuracy: 0.8,
  bestAvgResponseTimeMs: 3500,
  stars: 2,
  plays: 2,
  lastPlayedAt: '2026-06-08T00:00:00Z',
  ...overrides,
});

describe('applyLevelBest', () => {
  it('is a no-op for sessions with no level (legacy workouts)', () => {
    const prev = { 'memory-sequence': { 3: mkPrevBest() } } as const;
    const r = applyLevelBest(prev as any, mkResult({ level: undefined }));
    expect(r.bestPerLevel).toBe(prev);
    expect(r.delta).toBeNull();
  });

  it('marks a first clear when there is no prior best', () => {
    const r = applyLevelBest({}, mkResult());
    expect(r.delta).not.toBeNull();
    expect(r.delta!.isFirstClear).toBe(true);
    expect(r.delta!.previousBestScore).toBe(0);
    expect(r.delta!.newBestScore).toBe(500);
    // First clear at 85% accuracy = 2 stars.
    expect(r.delta!.newStars).toBe(2);
    expect(r.delta!.isNewStarTier).toBe(true);
  });

  it('flags isNewBest when the session score strictly beats the prior best', () => {
    const prev = { 'memory-sequence': { 3: mkPrevBest({ bestScore: 400 }) } };
    const r = applyLevelBest(prev as any, mkResult({ totalScore: 501 }));
    expect(r.delta!.isNewBest).toBe(true);
    expect(r.delta!.newBestScore).toBe(501);
    expect(r.delta!.previousBestScore).toBe(400);
  });

  it('does NOT flag isNewBest when the session merely ties the prior best', () => {
    const prev = { 'memory-sequence': { 3: mkPrevBest({ bestScore: 500 }) } };
    const r = applyLevelBest(prev as any, mkResult({ totalScore: 500 }));
    expect(r.delta!.isNewBest).toBe(false);
  });

  it('flags isNewStarTier when accuracy crosses the 95% threshold', () => {
    const prev = { 'memory-sequence': { 3: mkPrevBest({ bestAccuracy: 0.9, stars: 2 }) } };
    const r = applyLevelBest(prev as any, mkResult({ accuracy: 0.97 }));
    expect(r.delta!.previousStars).toBe(2);
    expect(r.delta!.newStars).toBe(3);
    expect(r.delta!.isNewStarTier).toBe(true);
  });

  it('does NOT flag isNewStarTier when already at max stars', () => {
    const prev = { 'memory-sequence': { 3: mkPrevBest({ bestAccuracy: 0.98, stars: 3 }) } };
    const r = applyLevelBest(prev as any, mkResult({ accuracy: 1.0 }));
    expect(r.delta!.newStars).toBe(3);
    expect(r.delta!.isNewStarTier).toBe(false);
  });

  it('preserves other-exercise buckets untouched', () => {
    const prev = {
      'memory-sequence': { 3: mkPrevBest() },
      analogies: { 1: mkPrevBest({ bestScore: 999 }) },
    } as any;
    const r = applyLevelBest(prev, mkResult({ exerciseType: 'memory-sequence' }));
    expect(r.bestPerLevel.analogies).toBe(prev.analogies);
  });
});
