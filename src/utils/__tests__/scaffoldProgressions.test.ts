import { ExerciseType } from '../../types';
import { getAvailableEngines } from '../engines';
import { getProgression, getProgressedExerciseTypes } from '../engines/progressions';
import { levelToLegacyDifficulty, validateProgression } from '../engines/levelSpec';
import { makeScaffoldProgression } from '../engines/levels/scaffold';

const SCAFFOLDED: ExerciseType[] = [
  'addition',
  'number-memory',
  'word-list-recall',
  'focus-count',
  'odd-symbol',
  'word-match',
  'sentence-fix',
];

const RICH_6_LEVEL: ExerciseType[] = [
  'odd-one-out',
  'equation-fix',
];

// Extended-ladder progressions (12 levels with a mid-ladder boss + endgame boss).
const RICH_12_LEVEL: ExerciseType[] = [
  'analogies',
];

describe('scaffold progressions', () => {
  it.each(SCAFFOLDED)('%s has a valid registered progression', (type) => {
    const progression = getProgression(type);
    expect(progression).toBeDefined();
    expect(progression!.exerciseType).toBe(type);
    expect(validateProgression(progression!)).toEqual([]);
  });

  it.each(SCAFFOLDED)('%s maps levels 1-4 to beginner/easy/medium/hard', (type) => {
    const p = getProgression(type)!;
    expect(levelToLegacyDifficulty(p, 1)).toBe('beginner');
    expect(levelToLegacyDifficulty(p, 2)).toBe('easy');
    expect(levelToLegacyDifficulty(p, 3)).toBe('medium');
    expect(levelToLegacyDifficulty(p, 4)).toBe('hard');
  });

  it('every registered engine has a progression (scaffold or rich)', () => {
    const engineTypes = new Set(getAvailableEngines().map((e) => e.meta.type));
    const progressedTypes = new Set(getProgressedExerciseTypes());
    engineTypes.forEach((t) => {
      expect(progressedTypes.has(t)).toBe(true);
    });
  });

  it.each(RICH_6_LEVEL)('%s has a valid 6-level rich progression', (type) => {
    const p = getProgression(type);
    expect(p).toBeDefined();
    expect(p!.exerciseType).toBe(type);
    expect(p!.levels).toHaveLength(6);
    expect(p!.levels[5].isBoss).toBe(true);
    expect(validateProgression(p!)).toEqual([]);
  });

  it.each(RICH_12_LEVEL)('%s has a valid 12-level rich progression', (type) => {
    const p = getProgression(type);
    expect(p).toBeDefined();
    expect(p!.exerciseType).toBe(type);
    expect(p!.levels).toHaveLength(12);
    // Endgame boss at L12 (index 11); mid-ladder boss at L6 (index 5).
    expect(p!.levels[5].isBoss).toBe(true);
    expect(p!.levels[11].isBoss).toBe(true);
    expect(validateProgression(p!)).toEqual([]);
  });

  it('makeScaffoldProgression produces a valid 4-level progression for any type', () => {
    const p = makeScaffoldProgression('multiplication'); // any type works
    expect(p.levels.map((l) => l.level)).toEqual([1, 2, 3, 4]);
    expect(validateProgression(p)).toEqual([]);
    expect(p.levels[3].unlock).toEqual({}); // top level has no further criteria
  });
});
