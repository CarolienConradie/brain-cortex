import {
  __clearProgressionsForTesting,
  __restoreDefaultProgressionsForTesting,
  __setProgressionForTesting,
  getProgressedExerciseTypes,
  getProgression,
} from '../engines/progressions';
import { LevelProgression } from '../engines/levelSpec';

const multProgression: LevelProgression = {
  exerciseType: 'multiplication',
  levels: [
    { level: 1, label: 'L1', mechanics: [], vector: {}, unlock: { minSessions: 1 } },
    { level: 2, label: 'L2', mechanics: [], vector: {}, unlock: {} },
  ],
};

describe('progressions registry', () => {
  beforeEach(() => __clearProgressionsForTesting());
  // Restore the production set so later test files in the same jest worker
  // still see the standard registry.
  afterAll(() => __restoreDefaultProgressionsForTesting());

  it('returns undefined for unregistered exercise types', () => {
    expect(getProgression('multiplication')).toBeUndefined();
    expect(getProgressedExerciseTypes()).toEqual([]);
  });

  it('stores and retrieves a registered progression', () => {
    __setProgressionForTesting('multiplication', multProgression);
    expect(getProgression('multiplication')).toBe(multProgression);
    expect(getProgressedExerciseTypes()).toEqual(['multiplication']);
  });

  it('removes a progression when undefined is set', () => {
    __setProgressionForTesting('multiplication', multProgression);
    __setProgressionForTesting('multiplication', undefined);
    expect(getProgression('multiplication')).toBeUndefined();
    expect(getProgressedExerciseTypes()).toEqual([]);
  });

  it('__clearProgressionsForTesting wipes the registry', () => {
    __setProgressionForTesting('multiplication', multProgression);
    __setProgressionForTesting('addition', { ...multProgression, exerciseType: 'addition' });
    __clearProgressionsForTesting();
    expect(getProgressedExerciseTypes()).toEqual([]);
  });
});
