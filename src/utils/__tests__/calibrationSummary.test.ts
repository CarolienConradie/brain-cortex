import { bandFor, calibrationRows, describeBand } from '../calibrationSummary';

const cal = (intensity: number, trials = 40) => ({ intensity, trials, sessions: 4 });

describe('bandFor', () => {
  it('names the three positions a player can be in', () => {
    expect(bandFor(0.05)).toBe('easing');
    expect(bandFor(0.5)).toBe('settled');
    expect(bandFor(0.95)).toBe('topping-out');
  });

  it('describes every band without leaking the internals', () => {
    (['easing', 'settled', 'topping-out'] as const).forEach((b) => {
      const text = describeBand(b);
      expect(text.length).toBeGreaterThan(10);
      // The player should never be shown the word "intensity" or a raw number.
      expect(text).not.toMatch(/intensity|0\.\d/);
    });
  });
});

describe('calibrationRows', () => {
  it('omits exercises with no calibration rather than inventing one', () => {
    // A made-up position is worse than no position.
    expect(calibrationRows({ byLevel: {}, exerciseLevels: {} })).toEqual([]);
  });

  it('omits an entry that exists but has no answers behind it', () => {
    const rows = calibrationRows({
      byLevel: { 'pattern:1': { intensity: 0.3, trials: 0, sessions: 0 } },
      exerciseLevels: { pattern: { highestUnlocked: 1, currentLevel: 1 } },
    });
    expect(rows).toEqual([]);
  });

  it('reads the calibration for the level the player is actually on', () => {
    const rows = calibrationRows({
      byLevel: { 'pattern:1': cal(0.2), 'pattern:3': cal(0.9) },
      exerciseLevels: { pattern: { highestUnlocked: 3, currentLevel: 3 } },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ level: 3, intensity: 0.9, band: 'topping-out' });
  });

  it('carries the level label so the row means something to a player', () => {
    const rows = calibrationRows({
      byLevel: { 'memory-sequence:4': cal(0.5) },
      exerciseLevels: { 'memory-sequence': { highestUnlocked: 4, currentLevel: 4 } },
    });
    expect(rows[0].levelLabel).toBe('Reverser');
    expect(rows[0].title).toBe('Memory Recall');
  });

  it('flags a reading with too little evidence behind it', () => {
    const rows = calibrationRows({
      byLevel: { 'pattern:1': cal(0.5, 4) },
      exerciseLevels: { pattern: { highestUnlocked: 1, currentLevel: 1 } },
    });
    expect(rows[0].provisional).toBe(true);
  });

  it('puts whoever is closest to moving up first', () => {
    const rows = calibrationRows({
      byLevel: { 'pattern:1': cal(0.2), 'stroop:1': cal(0.9), 'analogies:1': cal(0.5) },
      exerciseLevels: {
        pattern: { highestUnlocked: 1, currentLevel: 1 },
        stroop: { highestUnlocked: 1, currentLevel: 1 },
        analogies: { highestUnlocked: 1, currentLevel: 1 },
      },
    });
    expect(rows.map((r) => r.exerciseType)).toEqual(['stroop', 'analogies', 'pattern']);
  });

  it('defaults to level 1 when the player has no level state yet', () => {
    const rows = calibrationRows({
      byLevel: { 'pattern:1': cal(0.6) },
      exerciseLevels: {},
    });
    expect(rows[0].level).toBe(1);
  });
});
