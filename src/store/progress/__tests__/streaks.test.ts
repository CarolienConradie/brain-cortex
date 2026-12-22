import {
  applyStreakBonus,
  nextStreakAfterActivity,
  resolveStreakBreak,
  applyRestDay,
} from '../streaks';

const T = '2026-06-10';
const Y = '2026-06-09';

describe('applyStreakBonus', () => {
  it('adds no bonus on day 1', () => {
    expect(applyStreakBonus(100, 1)).toBe(100);
  });

  it('adds 10% per streak day', () => {
    expect(applyStreakBonus(100, 2)).toBe(110);
    expect(applyStreakBonus(100, 5)).toBe(140);
  });

  it('caps at +90% (Math.min(streak-1, 9) * 0.1 stops at 0.9)', () => {
    // Note the comment in streaks.ts says "+100% at streak 10+" but the math
    // actually caps at +90%. Documenting current behaviour; fix the comment or
    // the formula, but do it as a separate decision.
    expect(applyStreakBonus(100, 10)).toBe(190);
    expect(applyStreakBonus(100, 50)).toBe(190);
  });
});

describe('nextStreakAfterActivity', () => {
  it('is a no-op when the user already played today', () => {
    const r = nextStreakAfterActivity({
      streak: 4, recoveryShields: 0, lastActiveDate: T, today: T, yesterday: Y,
    });
    expect(r).toEqual({ streak: 4, recoveryShields: 0 });
  });

  it('increments the streak when the user played yesterday', () => {
    const r = nextStreakAfterActivity({
      streak: 4, recoveryShields: 0, lastActiveDate: Y, today: T, yesterday: Y,
    });
    expect(r.streak).toBe(5);
  });

  it('starts a streak from a null lastActive', () => {
    const r = nextStreakAfterActivity({
      streak: 0, recoveryShields: 0, lastActiveDate: null, today: T, yesterday: Y,
    });
    expect(r.streak).toBe(1);
  });

  it('banks a shield exactly on day 7', () => {
    const r = nextStreakAfterActivity({
      streak: 6, recoveryShields: 0, lastActiveDate: Y, today: T, yesterday: Y,
    });
    expect(r).toEqual({ streak: 7, recoveryShields: 1 });
  });

  it('caps banked shields at 2', () => {
    const r = nextStreakAfterActivity({
      streak: 13, recoveryShields: 2, lastActiveDate: Y, today: T, yesterday: Y,
    });
    expect(r).toEqual({ streak: 14, recoveryShields: 2 });
  });

  it('resets to 1 after a missed day', () => {
    const r = nextStreakAfterActivity({
      streak: 10, recoveryShields: 1, lastActiveDate: '2026-06-01', today: T, yesterday: Y,
    });
    expect(r).toEqual({ streak: 1, recoveryShields: 1 });
  });
});

describe('applyRestDay', () => {
  it('returns null when no shields are banked', () => {
    expect(applyRestDay({
      streak: 5, recoveryShields: 0, lastActiveDate: Y, today: T, yesterday: Y,
    })).toBeNull();
  });

  it('returns null when the user already trained today', () => {
    expect(applyRestDay({
      streak: 5, recoveryShields: 2, lastActiveDate: T, today: T, yesterday: Y,
    })).toBeNull();
  });

  it('advances the streak and burns one shield when contiguous', () => {
    const r = applyRestDay({
      streak: 5, recoveryShields: 2, lastActiveDate: Y, today: T, yesterday: Y,
    });
    expect(r).toEqual({ lastActiveDate: T, streak: 6, recoveryShields: 1 });
  });

  it('starts a fresh streak of 1 when resting after a gap', () => {
    const r = applyRestDay({
      streak: 8, recoveryShields: 1, lastActiveDate: '2026-01-01', today: T, yesterday: Y,
    });
    // Rest after a multi-day gap starts a fresh streak, you can't rest your
    // way back into a streak you already broke.
    expect(r).toEqual({ lastActiveDate: T, streak: 1, recoveryShields: 0 });
  });

  it('lets a brand-new user use a shield (starts streak at 1)', () => {
    const r = applyRestDay({
      streak: 0, recoveryShields: 1, lastActiveDate: null, today: T, yesterday: Y,
    });
    expect(r).toEqual({ lastActiveDate: T, streak: 1, recoveryShields: 0 });
  });
});

describe('resolveStreakBreak', () => {
  it('returns null when there is no lastActive', () => {
    expect(resolveStreakBreak({
      streak: 0, recoveryShields: 0, lastActiveDate: null, today: T, yesterday: Y,
    })).toBeNull();
  });

  it('returns null when the user played today or yesterday', () => {
    expect(resolveStreakBreak({
      streak: 5, recoveryShields: 0, lastActiveDate: T, today: T, yesterday: Y,
    })).toBeNull();
    expect(resolveStreakBreak({
      streak: 5, recoveryShields: 0, lastActiveDate: Y, today: T, yesterday: Y,
    })).toBeNull();
  });

  it('has nothing to break once the streak is gone', () => {
    // Left unchecked this reported a broken streak on every launch, and spent
    // a shield on a streak of zero.
    expect(resolveStreakBreak({
      streak: 0, recoveryShields: 1, lastActiveDate: '2026-06-01', today: T, yesterday: Y,
    })).toBeNull();
  });

  it('burns a shield to save a broken streak', () => {
    const patch = resolveStreakBreak({
      streak: 5, recoveryShields: 1, lastActiveDate: '2026-06-01', today: T, yesterday: Y,
    });
    expect(patch).toEqual({ lastActiveDate: Y, recoveryShields: 0 });
  });

  it('resets streak to 0 when no shields are banked', () => {
    const patch = resolveStreakBreak({
      streak: 5, recoveryShields: 0, lastActiveDate: '2026-06-01', today: T, yesterday: Y,
    });
    expect(patch).toEqual({ streak: 0 });
  });
});
