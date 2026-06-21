import { multiplicationProgression } from '../engines/levels/multiplication.levels';
import { levelToLegacyDifficulty, validateProgression } from '../engines/levelSpec';
import { getProgression } from '../engines/progressions';

describe('multiplication progression', () => {
  it('is a valid progression', () => {
    expect(validateProgression(multiplicationProgression)).toEqual([]);
  });

  it('has 6 contiguous levels', () => {
    expect(multiplicationProgression.levels.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('maps L1–L4 to their corresponding legacy difficulties', () => {
    expect(levelToLegacyDifficulty(multiplicationProgression, 1)).toBe('beginner');
    expect(levelToLegacyDifficulty(multiplicationProgression, 2)).toBe('easy');
    expect(levelToLegacyDifficulty(multiplicationProgression, 3)).toBe('medium');
    expect(levelToLegacyDifficulty(multiplicationProgression, 4)).toBe('hard');
  });

  it('keeps L5+ on the hard legacy track for back-compat callers (CAT, mistake-replay)', () => {
    expect(levelToLegacyDifficulty(multiplicationProgression, 5)).toBe('hard');
    expect(levelToLegacyDifficulty(multiplicationProgression, 6)).toBe('hard');
  });

  it('tightens par time monotonically across the ladder', () => {
    const pars = multiplicationProgression.levels.map((l) => l.vector.parTimeMs ?? 0);
    for (let i = 1; i < pars.length; i++) {
      expect(pars[i]).toBeLessThan(pars[i - 1]);
    }
  });

  it('marks level 6 as a boss', () => {
    const boss = multiplicationProgression.levels[5];
    expect(boss.isBoss).toBe(true);
    expect(boss.mechanics).toContain('boss');
  });

  it('falls back to beginner for an unknown level', () => {
    expect(levelToLegacyDifficulty(multiplicationProgression, 99)).toBe('beginner');
  });

  it('gives the top level no further unlock criteria', () => {
    const top = multiplicationProgression.levels[multiplicationProgression.levels.length - 1];
    expect(top.unlock).toEqual({});
  });
});

describe('progressions registry — multiplication auto-registration', () => {
  it('exposes the multiplication progression by default', () => {
    expect(getProgression('multiplication')).toBe(multiplicationProgression);
  });
});
