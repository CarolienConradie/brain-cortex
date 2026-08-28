import {
  assessUnlock,
  deriveHighestUnlocked,
  MasterySessionLike,
} from '../masteryEngine';
import { LevelProgression } from '../engines/levelSpec';

// Two-level progression used for most cases — keeps the unlock target obvious.
function progressionWith(criteria: Partial<import('../engines/levelSpec').UnlockCriteria>): LevelProgression {
  return {
    exerciseType: 'multiplication',
    levels: [
      {
        level: 1,
        label: 'L1',
        mechanics: [],
        vector: { parTimeMs: 4000 },
        unlock: criteria,
      },
      {
        level: 2,
        label: 'L2',
        mechanics: [],
        vector: { parTimeMs: 3500 },
        unlock: {},
      },
    ],
  };
}

const session = (overrides: Partial<MasterySessionLike> = {}): MasterySessionLike => ({
  level: 1,
  accuracy: 1,
  avgResponseTimeMs: 2000,
  hintsUsed: 0,
  isBossRound: false,
  ...overrides,
});

describe('assessUnlock — empty / boundary cases', () => {
  it('returns not-ready and zero progress when no sessions yet', () => {
    const r = assessUnlock(progressionWith({ minSessions: 3 }), 1, []);
    expect(r.ready).toBe(false);
    expect(r.progressToNext).toBe(0);
    expect(r.highestUnlocked).toBe(1);
    expect(r.nextLevel?.level).toBe(2);
  });

  it('returns no next level when at the top of the progression', () => {
    const r = assessUnlock(progressionWith({ minSessions: 1 }), 2, [session({ level: 2 })]);
    expect(r.nextLevel).toBeNull();
    expect(r.ready).toBe(false);
    expect(r.progressToNext).toBe(1);
  });

  it('handles unknown current level without crashing', () => {
    const r = assessUnlock(progressionWith({ minSessions: 1 }), 99, []);
    expect(r.nextLevel).toBeNull();
    expect(r.ready).toBe(false);
  });

  it('does not unlock when the level has no criteria (would auto-grant)', () => {
    // assessUnlock requires at least one criterion to mark ready — guards
    // against accidental "always unlocked" behaviour from an empty unlock.
    const r = assessUnlock(progressionWith({}), 1, [session()]);
    expect(r.ready).toBe(false);
  });
});

describe('assessUnlock — individual criteria', () => {
  it('minSessions unlocks once count is met', () => {
    const prog = progressionWith({ minSessions: 3 });
    const hist = [session(), session(), session()];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(true);
    expect(r.highestUnlocked).toBe(2);
    expect(r.blockers).toHaveLength(0);
  });

  it('minSessions reports a blocker when short', () => {
    const r = assessUnlock(progressionWith({ minSessions: 3 }), 1, [session()]);
    expect(r.ready).toBe(false);
    expect(r.blockers).toEqual([{ kind: 'minSessions', have: 1, need: 3 }]);
  });

  it('minAccuracy averages over the rolling window', () => {
    // windowSize defaults to 5; last 5 average to 0.8 which meets 0.8 bar.
    const prog = progressionWith({ minAccuracy: 0.8 });
    const hist = [
      session({ accuracy: 0.0 }),  // dropped by window
      session({ accuracy: 0.6 }),
      session({ accuracy: 0.8 }),
      session({ accuracy: 0.8 }),
      session({ accuracy: 1.0 }),
      session({ accuracy: 0.8 }),
    ];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(true);
  });

  it('minAccuracy fails when rolling average is below bar', () => {
    const prog = progressionWith({ minAccuracy: 0.9 });
    const hist = [session({ accuracy: 0.6 }), session({ accuracy: 0.6 })];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(false);
    expect(r.blockers[0]).toMatchObject({ kind: 'minAccuracy' });
  });

  it('minStreak counts consecutive most-recent perfect sessions when no accuracy bar set', () => {
    const prog = progressionWith({ minStreak: 3 });
    const hist = [
      session({ accuracy: 0.5 }),  // breaks any older streak
      session({ accuracy: 1 }),
      session({ accuracy: 1 }),
      session({ accuracy: 1 }),
    ];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(true);
  });

  it('minStreak uses minAccuracy as the bar when both are set', () => {
    // All four sessions clear the 0.8 bar but none are perfect — proves the
    // streak counts "above bar" rather than "perfect only".
    const prog = progressionWith({ minAccuracy: 0.8, minStreak: 3 });
    const hist = [
      session({ accuracy: 0.8 }),
      session({ accuracy: 0.85 }),
      session({ accuracy: 0.9 }),
      session({ accuracy: 0.85 }),
    ];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(true);
  });

  it('minStreak breaks on the most recent miss', () => {
    const prog = progressionWith({ minStreak: 2 });
    const hist = [
      session({ accuracy: 1 }),
      session({ accuracy: 1 }),
      session({ accuracy: 0.3 }),  // most recent — breaks the streak
    ];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(false);
    const streakBlocker = r.blockers.find((b) => b.kind === 'minStreak');
    expect(streakBlocker?.have).toBe(0);
  });

  it('noHintCompletions counts sessions with hintsUsed === 0', () => {
    const prog = progressionWith({ noHintCompletions: 2 });
    const hist = [
      session({ hintsUsed: 1 }),
      session({ hintsUsed: 0 }),
      session({ hintsUsed: 0 }),
    ];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(true);
  });

  it('noHintCompletions blocks when hints were used too often', () => {
    const prog = progressionWith({ noHintCompletions: 2 });
    const hist = [session({ hintsUsed: 1 }), session({ hintsUsed: 2 })];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(false);
  });

  it('bossWinsRequired only counts boss-round successes', () => {
    const prog = progressionWith({ bossWinsRequired: 1 });
    const hist = [
      session({ isBossRound: false, accuracy: 1 }),  // not a boss
      session({ isBossRound: true, accuracy: 0.8 }),  // boss but not perfect
      session({ isBossRound: true, accuracy: 1 }),   // counts
    ];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(true);
  });

  it('bossWinsRequired uses minAccuracy as pass bar when set', () => {
    const prog = progressionWith({ minAccuracy: 0.7, bossWinsRequired: 1 });
    const hist = [session({ isBossRound: true, accuracy: 0.75 })];
    const r = assessUnlock(prog, 1, hist);
    // accuracy criterion needs window avg, but with one session it equals 0.75 ≥ 0.7
    expect(r.ready).toBe(true);
  });

  it('minSpeedRatio compares window average against par time', () => {
    // par 4000ms; avg 2000ms → ratio 0.5
    const prog = progressionWith({ minSpeedRatio: 0.4 });
    const hist = [session({ avgResponseTimeMs: 2000 }), session({ avgResponseTimeMs: 2000 })];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(true);
  });

  it('minSpeedRatio reports blocker when too slow', () => {
    const prog = progressionWith({ minSpeedRatio: 0.6 });
    const hist = [session({ avgResponseTimeMs: 3500 })]; // ratio 0.125
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(false);
    expect(r.blockers.find((b) => b.kind === 'minSpeedRatio')?.have).toBeCloseTo(0.125, 2);
  });
});

describe('assessUnlock — composite & filtering', () => {
  it('requires every criterion to be met', () => {
    const prog = progressionWith({ minSessions: 3, minAccuracy: 0.9 });
    const hist = [
      session({ accuracy: 1 }),
      session({ accuracy: 1 }),
      session({ accuracy: 1 }),
    ];
    expect(assessUnlock(prog, 1, hist).ready).toBe(true);
    // Now break accuracy — should fail even though session count is met.
    const hist2 = [
      session({ accuracy: 0.5 }),
      session({ accuracy: 0.5 }),
      session({ accuracy: 0.5 }),
    ];
    expect(assessUnlock(prog, 1, hist2).ready).toBe(false);
  });

  it('ignores sessions from other levels', () => {
    const prog = progressionWith({ minSessions: 2 });
    const hist = [
      session({ level: 2 }),  // wrong level — ignored
      session({ level: 1 }),
    ];
    const r = assessUnlock(prog, 1, hist);
    expect(r.ready).toBe(false);
    expect(r.blockers).toEqual([{ kind: 'minSessions', have: 1, need: 2 }]);
  });

  it('progressToNext averages criterion ratios and clamps to 1', () => {
    const prog = progressionWith({ minSessions: 4, minAccuracy: 1 });
    const hist = [session({ accuracy: 0.5 }), session({ accuracy: 0.5 })];
    const r = assessUnlock(prog, 1, hist);
    // session ratio 2/4 = 0.5; accuracy ratio 0.5/1 = 0.5; avg = 0.5
    expect(r.progressToNext).toBeCloseTo(0.5, 5);
  });
});

describe('deriveHighestUnlocked', () => {
  it('walks forward through cleared levels and stops at the first gap', () => {
    const prog: LevelProgression = {
      exerciseType: 'multiplication',
      levels: [
        { level: 1, label: 'L1', mechanics: [], vector: {}, unlock: { minSessions: 1 } },
        { level: 2, label: 'L2', mechanics: [], vector: {}, unlock: { minSessions: 2 } },
        { level: 3, label: 'L3', mechanics: [], vector: {}, unlock: {} },
      ],
    };
    const hist = [
      session({ level: 1 }),
      session({ level: 2 }),  // only one at level 2 — short of the bar
    ];
    expect(deriveHighestUnlocked(prog, hist)).toBe(2);
  });

  it('caps at the last level number', () => {
    const prog: LevelProgression = {
      exerciseType: 'multiplication',
      levels: [
        { level: 1, label: 'L1', mechanics: [], vector: {}, unlock: { minSessions: 1 } },
        { level: 2, label: 'L2', mechanics: [], vector: {}, unlock: {} },
      ],
    };
    expect(deriveHighestUnlocked(prog, [session({ level: 1 })])).toBe(2);
  });
});

describe('minItemsMastered — gating on the body of facts, not the session count', () => {
  const prog = progressionWith({ minSessions: 1, minItemsMastered: 52 });
  const hist = [session({ level: 1, accuracy: 1 })];

  it('blocks the unlock while the grid is unlearned, however many sessions you play', () => {
    // The point of the criterion: turning up and scoring well on whichever
    // facts you happened to be asked is not the same as knowing all of them.
    const many = Array.from({ length: 30 }, () => session({ level: 1, accuracy: 1 }));
    const r = assessUnlock(prog, 1, many, { itemsMastered: 10 });
    expect(r.ready).toBe(false);
    expect(r.blockers.map((b) => b.kind)).toContain('minItemsMastered');
  });

  it('reports honest progress toward the bar', () => {
    const r = assessUnlock(prog, 1, hist, { itemsMastered: 26 });
    const blocker = r.blockers.find((b) => b.kind === 'minItemsMastered')!;
    expect(blocker.have).toBe(26);
    expect(blocker.need).toBe(52);
  });

  it('opens once enough facts are genuinely known', () => {
    expect(assessUnlock(prog, 1, hist, { itemsMastered: 52 }).ready).toBe(true);
  });

  it('treats a missing context as nothing mastered rather than as a pass', () => {
    // A caller that forgets to supply the count must not accidentally unlock
    // the level — fail closed.
    expect(assessUnlock(prog, 1, hist).ready).toBe(false);
  });

  it('is ignored by levels that do not set it', () => {
    const plain = progressionWith({ minSessions: 1 });
    expect(assessUnlock(plain, 1, hist, { itemsMastered: 0 }).ready).toBe(true);
  });
});
