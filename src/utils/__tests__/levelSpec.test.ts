import {
  DEFAULT_WINDOW_SIZE,
  LevelProgression,
  getLevel,
  validateProgression,
} from '../engines/levelSpec';

const validProgression: LevelProgression = {
  exerciseType: 'multiplication',
  levels: [
    {
      level: 1,
      label: 'L1',
      mechanics: [],
      vector: { itemCount: 3 },
      unlock: { minSessions: 3, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'L2',
      mechanics: ['distractors'],
      vector: { itemCount: 4, distractorCount: 2 },
      unlock: { minStreak: 2 },
    },
    {
      level: 3,
      label: 'Boss',
      mechanics: ['boss'],
      vector: { itemCount: 5 },
      unlock: {},   // top level — no next, so empty unlock is fine
      isBoss: true,
    },
  ],
};

describe('levelSpec', () => {
  it('exposes a sensible default window size', () => {
    expect(DEFAULT_WINDOW_SIZE).toBeGreaterThan(0);
  });

  it('getLevel finds existing levels and returns undefined for missing ones', () => {
    expect(getLevel(validProgression, 2)?.label).toBe('L2');
    expect(getLevel(validProgression, 99)).toBeUndefined();
  });

  it('validateProgression returns no errors for a valid progression', () => {
    expect(validateProgression(validProgression)).toEqual([]);
  });

  it('flags non-contiguous level numbering', () => {
    const bad: LevelProgression = {
      ...validProgression,
      levels: [
        { ...validProgression.levels[0], level: 1 },
        { ...validProgression.levels[1], level: 3 }, // skipped 2
      ],
    };
    const errors = validateProgression(bad);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join(' ')).toMatch(/should be numbered 2/);
  });

  it('flags a non-final level with no unlock criteria', () => {
    const bad: LevelProgression = {
      exerciseType: 'multiplication',
      levels: [
        { level: 1, label: 'L1', mechanics: [], vector: {}, unlock: {} },
        { level: 2, label: 'L2', mechanics: [], vector: {}, unlock: {} },
      ],
    };
    const errors = validateProgression(bad);
    expect(errors.join(' ')).toMatch(/level 1 has no unlock criteria/);
  });

  it('flags empty progressions', () => {
    const errors = validateProgression({ exerciseType: 'multiplication', levels: [] });
    expect(errors).toContain('progression has no levels');
  });
});
