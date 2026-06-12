import { planWorkout } from '../workoutScheduler';
import { DOMAIN_ORDER } from '../../constants/domains';
import type { DomainStat } from '../../store/progressStore';
import type { CognitiveDomain, Difficulty } from '../../types';

function mkDomains(
  overrides: Partial<Record<CognitiveDomain, Partial<DomainStat>>> = {}
): Record<CognitiveDomain, DomainStat> {
  const base = {} as Record<CognitiveDomain, DomainStat>;
  DOMAIN_ORDER.forEach((d) => {
    base[d] = {
      score: 60,
      sessions: 1,
      bestAccuracy: 0.8,
      lastPlayed: null,
      adaptiveDifficulty: 'medium',
      ...(overrides[d] ?? {}),
    };
  });
  return base;
}

const baseParams = {
  dateStr: '2026-06-01',
  baselineScores: {} as Partial<Record<CognitiveDomain, number>>,
  recentDomains: [] as CognitiveDomain[],
};

describe('planWorkout', () => {
  it('returns exactly `count` exercises', () => {
    expect(planWorkout({ ...baseParams, count: 3, domains: mkDomains() })).toHaveLength(3);
    expect(planWorkout({ ...baseParams, count: 5, domains: mkDomains() })).toHaveLength(5);
  });

  it('selects the weakest domains and drops the strongest (count < domains)', () => {
    const domains = mkDomains({
      memory: { score: 10 },
      speed: { score: 20 },
      attention: { score: 90 },
      reasoning: { score: 92 },
      language: { score: 95 },
    });
    const types = planWorkout({ ...baseParams, count: 3, domains }).map((e) => e.exerciseType);
    expect(types).toContain('memory-sequence'); // weakest is included
    expect(types).not.toContain('word-match');  // strongest (language) is excluded
  });

  it('gives the weakest domain extra slots when count exceeds domains', () => {
    const domains = mkDomains({
      memory: { score: 5 },
      speed: { score: 95 },
      attention: { score: 95 },
      reasoning: { score: 95 },
      language: { score: 95 },
    });
    const memoryCount = planWorkout({ ...baseParams, count: 8, domains }).filter(
      (e) => e.exerciseType === 'memory-sequence'
    ).length;
    expect(memoryCount).toBeGreaterThanOrEqual(2);
  });

  it('deprioritises a recently-trained domain (rotation)', () => {
    // speed & memory tie; memory was trained recently → speed should rank higher
    const domains = mkDomains({
      speed: { score: 50 },
      memory: { score: 50 },
      attention: { score: 90 },
      reasoning: { score: 90 },
      language: { score: 90 },
    });
    const ex = planWorkout({ ...baseParams, count: 1, domains, recentDomains: ['memory'] });
    expect(ex[0].exerciseType).toBe('multiplication'); // speed
  });

  it('starts with an easier warm-up and uses per-domain difficulty otherwise', () => {
    const domains = mkDomains();
    DOMAIN_ORDER.forEach((d) => (domains[d].adaptiveDifficulty = 'hard' as Difficulty));
    const ex = planWorkout({ ...baseParams, count: 3, domains });
    expect(ex[0].difficulty).toBe('medium'); // warm-up: one notch below hard
    expect(ex.slice(1).every((e) => e.difficulty === 'hard')).toBe(true);
  });

  it('is deterministic for a given date and inputs', () => {
    const p = { ...baseParams, count: 5, domains: mkDomains() };
    expect(planWorkout(p)).toEqual(planWorkout(p));
  });
});
