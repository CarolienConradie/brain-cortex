import { planWorkout } from '../workoutScheduler';
import { DOMAIN_ORDER } from '../../constants/domains';
import { getAvailableEngines, getEngine } from '../../utils/engines';
import type { DomainStat } from '../../store/progressStore';
import type { CognitiveDomain, ExerciseType } from '../../types';
import type { ExerciseLevelState } from '../../store/progressMigration';

function allAtLevel(level: number): Partial<Record<ExerciseType, ExerciseLevelState>> {
  return Object.fromEntries(
    getAvailableEngines().map((e) => [
      e.meta.type,
      { highestUnlocked: level, currentLevel: level },
    ]),
  ) as Partial<Record<ExerciseType, ExerciseLevelState>>;
}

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
    // Multiple speed engines exist (multiplication, mental-math, addition); rotation
    // just needs to land in the speed domain, not a specific engine.
    expect(getEngine(ex[0].exerciseType).meta.domain).toBe('speed');
  });

  it('warm-up drops one level (level-driven path)', () => {
    const levels = allAtLevel(3);
    const ex = planWorkout({ ...baseParams, count: 3, domains: mkDomains(), exerciseLevels: levels });
    // First exercise should be at level 2 (warm-up: currentLevel 3 − 1)
    expect(ex[0].level).toBe(2);
    // Remaining exercises stay at the player's current level
    expect(ex.slice(1).every((e) => e.level === 3)).toBe(true);
  });

  it('warm-up does not drop below level 1', () => {
    const levels = allAtLevel(1);
    const ex = planWorkout({ ...baseParams, count: 2, domains: mkDomains(), exerciseLevels: levels });
    expect(ex[0].level).toBe(1);
  });

  it('defaults to level 1 when exerciseLevels omitted', () => {
    const ex = planWorkout({ ...baseParams, count: 3, domains: mkDomains() });
    // Every engine now has a progression, so level is always set
    expect(ex.every((e) => e.level === 1)).toBe(true);
  });

  it('sets the level field on AssignedExercise from exerciseLevels', () => {
    const levels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
      multiplication: { highestUnlocked: 5, currentLevel: 4 },
    };
    const ex = planWorkout({ ...baseParams, count: 5, domains: mkDomains(), exerciseLevels: levels });
    const mult = ex.find((e) => e.exerciseType === 'multiplication');
    if (mult) {
      // Non-warm-up multiplication should be at level 4
      const multIdx = ex.indexOf(mult);
      if (multIdx === 0) {
        expect(mult.level).toBe(3); // warm-up: 4-1
      } else {
        expect(mult.level).toBe(4);
      }
    }
  });

  it('templateId uses L{level} format for level-driven exercises', () => {
    const levels = allAtLevel(2);
    const ex = planWorkout({ ...baseParams, count: 3, domains: mkDomains(), exerciseLevels: levels });
    // All exercises have progressions, so templateId should use L{n} format
    ex.forEach((e) => {
      expect(e.templateId).toMatch(/-L\d+$/);
    });
  });

  it('is deterministic for a given date and inputs', () => {
    const p = { ...baseParams, count: 5, domains: mkDomains() };
    expect(planWorkout(p)).toEqual(planWorkout(p));
  });
});
