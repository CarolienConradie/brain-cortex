import { multiplicationProgression } from '../engines/levels/multiplication.levels';
import { levelToLegacyDifficulty, validateProgression } from '../engines/levelSpec';
import { getProgression } from '../engines/progressions';

describe('multiplication progression', () => {
  it('is a valid progression', () => {
    expect(validateProgression(multiplicationProgression)).toEqual([]);
  });

  it('has 4 contiguous levels', () => {
    expect(multiplicationProgression.levels.map((l) => l.level)).toEqual([1, 2, 3, 4]);
  });

  it('maps each level to the expected legacy difficulty', () => {
    expect(levelToLegacyDifficulty(multiplicationProgression, 1)).toBe('beginner');
    expect(levelToLegacyDifficulty(multiplicationProgression, 2)).toBe('easy');
    expect(levelToLegacyDifficulty(multiplicationProgression, 3)).toBe('medium');
    expect(levelToLegacyDifficulty(multiplicationProgression, 4)).toBe('hard');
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
