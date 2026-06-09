import { LEVEL_THRESHOLDS, getLevelFromXP, getLevelProgress } from '../../constants/levels';
import { ACHIEVEMENTS, ACHIEVEMENT_ORDER, RARITY_COLORS } from '../../constants/achievements';

describe('getLevelFromXP', () => {
  it('starts at level 1 with no XP', () => {
    expect(getLevelFromXP(0)).toBe(1);
  });

  it('crosses thresholds at the right XP', () => {
    expect(getLevelFromXP(299)).toBe(1);
    expect(getLevelFromXP(300)).toBe(2);
    expect(getLevelFromXP(749)).toBe(2);
    expect(getLevelFromXP(750)).toBe(3);
  });

  it('caps at the highest defined level', () => {
    expect(getLevelFromXP(9_999_999)).toBe(LEVEL_THRESHOLDS.length);
  });
});

describe('getLevelProgress', () => {
  it('reports zero progress at the start of a level', () => {
    const p = getLevelProgress(300);
    expect(p.level).toBe(2);
    expect(p.xpInLevel).toBe(0);
    expect(p.progress).toBe(0);
  });

  it('reports a fractional progress mid-level', () => {
    const p = getLevelProgress(525); // halfway between 300 and 750
    expect(p.level).toBe(2);
    expect(p.progress).toBeGreaterThan(0);
    expect(p.progress).toBeLessThan(1);
  });

  it('has strictly increasing thresholds', () => {
    for (let i = 1; i < LEVEL_THRESHOLDS.length; i++) {
      expect(LEVEL_THRESHOLDS[i]).toBeGreaterThan(LEVEL_THRESHOLDS[i - 1]);
    }
  });
});

describe('achievement catalog', () => {
  it('order covers exactly the catalog keys', () => {
    expect([...ACHIEVEMENT_ORDER].sort()).toEqual(Object.keys(ACHIEVEMENTS).sort());
  });

  it('every achievement is well-formed with a colored rarity', () => {
    Object.values(ACHIEVEMENTS).forEach((a) => {
      expect(a.title).toBeTruthy();
      expect(a.icon).toBeTruthy();
      expect(RARITY_COLORS[a.rarity]).toBeDefined();
    });
  });
});
