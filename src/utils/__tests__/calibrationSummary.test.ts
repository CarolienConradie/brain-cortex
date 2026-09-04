import { bandFor, calibrationRows, describeBand, plateauNudge } from '../calibrationSummary';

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

describe('plateauNudge', () => {
  const settled = (intensity: number, trials = 60) => ({ intensity, trials, sessions: 8 });

  const nudge = (over: {
    currentLevel?: number;
    highestUnlocked?: number;
    byLevel?: Record<string, ReturnType<typeof settled>>;
  } = {}) =>
    plateauNudge({
      exerciseType: 'memory-sequence',
      levelState: {
        currentLevel: over.currentLevel ?? 2,
        highestUnlocked: over.highestUnlocked ?? 5,
      },
      byLevel: over.byLevel ?? { 'memory-sequence:2': settled(0.95) },
    });

  it('spots a level that has been outgrown while a higher one sits open', () => {
    // The two halves of this were both in the store already and nothing put
    // them together: the staircase is pegged, and level 5 is unlocked.
    expect(nudge()).toMatchObject({
      currentLevel: 2,
      suggestedLevel: 5,
      suggestedLabel: 'Abstractor',
    });
  });

  it('stays quiet when there is nowhere to move up to', () => {
    expect(nudge({ currentLevel: 5, highestUnlocked: 5 })).toBeNull();
  });

  it('stays quiet mid-level, where the difficulty still has room', () => {
    expect(nudge({ byLevel: { 'memory-sequence:2': settled(0.5) } })).toBeNull();
  });

  it('waits for enough answers before calling it a plateau', () => {
    // The staircase takes big steps while warming up, so a high position after
    // a handful of questions means nothing.
    expect(nudge({ byLevel: { 'memory-sequence:2': settled(0.95, 6) } })).toBeNull();
  });

  it('stays quiet with no calibration for the level being played', () => {
    expect(nudge({ byLevel: { 'memory-sequence:4': settled(0.95) } })).toBeNull();
  });

  it('handles a player with no level state at all', () => {
    expect(plateauNudge({
      exerciseType: 'memory-sequence',
      levelState: undefined,
      byLevel: {},
    })).toBeNull();
  });

  it('suggests the highest level open, not merely the next one', () => {
    // Someone who unlocked several levels while replaying an early one should
    // be pointed at the top of what they have earned.
    expect(nudge({ currentLevel: 1, highestUnlocked: 4, byLevel: { 'memory-sequence:1': settled(0.9) } }))
      .toMatchObject({ suggestedLevel: 4 });
  });

  it('returns nothing for an exercise with no progression', () => {
    expect(plateauNudge({
      exerciseType: 'word-list-recall',
      levelState: { currentLevel: 1, highestUnlocked: 3 },
      byLevel: { 'word-list-recall:1': settled(0.95) },
    })).not.toMatchObject({ suggestedLevel: 0 });
  });
});
