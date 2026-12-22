import { HISTORY_LIMIT, mergeProgress } from '../mergeProgress';
import { completeSnapshot, getLevelFromXP, ProgressSnapshot, SessionRecord } from '../../progressStore';

/**
 * Two copies of one player's progress, each with something the other lacks.
 * Taking the newer one whole used to throw the other's sessions away.
 */

const DAY = '2026-12-2';
let clock = 0;
beforeEach(() => { clock = 0; });

/** A session on 2026-12-2`day`, each one a second after the last one made. */
const played = (day: number, over: Partial<SessionRecord> = {}): SessionRecord => ({
  date: `${DAY}${day}`, exerciseType: 'stroop', domain: 'attention', accuracy: 0.9,
  avgResponseTimeMs: 1500, totalScore: 900, xpEarned: 100, difficulty: 'medium', level: 2,
  completedAt: `${DAY}${day}T10:00:${String(clock++).padStart(2, '0')}.000Z`, ...over,
});

const copy = (over: Partial<ProgressSnapshot>) => completeSnapshot(over);

/** A copy with these sessions, and totals to match. */
const withSessions = (sessions: SessionRecord[], over: Partial<ProgressSnapshot> = {}) => copy({
  sessionHistory: sessions,
  xp: sessions.reduce((sum, r) => sum + r.xpEarned, 0),
  totalExercisesCompleted: sessions.length,
  ...over,
});

describe('when only one side has something new', () => {
  it('returns the newer copy itself, untouched', () => {
    const shared = played(1);
    const older = withSessions([shared], { updatedAt: 1, recoveryShields: 2, streak: 9 });
    const newer = withSessions([shared, played(2)], { updatedAt: 2, recoveryShields: 1, streak: 2 });
    expect(mergeProgress(older, newer)).toBe(newer);
    expect(mergeProgress(newer, older)).toBe(newer);
  });
});

describe('when both sides have something new', () => {
  const both = () => {
    const shared = played(1);
    const phone = played(2, { xpEarned: 20 });
    const computer = played(2, { xpEarned: 40 });
    return {
      a: withSessions([shared, phone], { updatedAt: 10 }),
      b: withSessions([shared, computer], { updatedAt: 20 }),
    };
  };

  it('keeps every session once, in the order they were played', () => {
    const { a, b } = both();
    const merged = mergeProgress(a, b);
    expect(merged.sessionHistory.map((r) => r.xpEarned)).toEqual([100, 20, 40]);
    expect(merged).toMatchObject({ xp: 160, totalExercisesCompleted: 3 });
  });

  it('comes out the same on both devices', () => {
    const { a, b } = both();
    expect(mergeProgress(a, b)).toEqual(mergeProgress(b, a));
  });

  it('counts as newer than both, and merging it again adds nothing', () => {
    const { a, b } = both();
    const merged = mergeProgress(a, b);
    expect(merged.updatedAt).toBeGreaterThan(20);
    expect(mergeProgress(a, merged)).toBe(merged);
    expect(mergeProgress(b, merged)).toBe(merged);
  });

  it('works out the level from the combined XP', () => {
    const a = withSessions([played(1, { xpEarned: 5000 })], { updatedAt: 1, level: 1 });
    const b = withSessions([played(2, { xpEarned: 5000 })], { updatedAt: 2, level: 1 });
    expect(mergeProgress(a, b).level).toBe(getLevelFromXP(10_000));
  });

  it('moves each domain by the sessions it was missing', () => {
    const a = withSessions([played(2, { domain: 'memory', exerciseType: 'memory-sequence', accuracy: 1 })], { updatedAt: 1 });
    const b = withSessions([played(3)], { updatedAt: 2 });
    const { domains } = mergeProgress(a, b);
    expect(domains.memory).toMatchObject({ sessions: 1, bestAccuracy: 1, lastPlayed: '2026-12-22' });
    expect(domains.memory.score).toBeGreaterThan(50);
  });
});

describe('a history that is full', () => {
  it('does not pay out sessions the newer copy has already dropped', () => {
    const minute = (i: number) => new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString();
    const all = Array.from({ length: HISTORY_LIMIT + 1 }, (_, i) => played(1, { completedAt: minute(i) }));
    const older = withSessions(all.slice(0, HISTORY_LIMIT), { updatedAt: 1, xp: 20_000 });
    const newer = withSessions(all.slice(1), { updatedAt: 2, xp: 20_100 });
    expect(mergeProgress(older, newer)).toBe(newer);

    // One that is really missing still counts, and the history stays full.
    const extra = played(1, { completedAt: minute(500), xpEarned: 7 });
    const merged = mergeProgress({ ...older, sessionHistory: [...older.sessionHistory, extra] }, newer);
    expect(merged.xp).toBe(20_107);
    expect(merged.sessionHistory).toHaveLength(HISTORY_LIMIT);
  });
});

describe('XP today', () => {
  it('adds up both devices on the same day', () => {
    const a = withSessions([played(2, { xpEarned: 20 })], { updatedAt: 1, xpEarnedToday: 20, xpEarnedTodayDate: '2026-12-22' });
    const b = withSessions([played(2, { xpEarned: 40 })], { updatedAt: 2, xpEarnedToday: 40, xpEarnedTodayDate: '2026-12-22' });
    expect(mergeProgress(a, b)).toMatchObject({ xpEarnedToday: 60, xpEarnedTodayDate: '2026-12-22' });
  });

  it('leaves yesterday out of it', () => {
    const a = withSessions([played(1, { xpEarned: 20 })], { updatedAt: 1, xpEarnedToday: 20, xpEarnedTodayDate: '2026-12-21' });
    const b = withSessions([played(2, { xpEarned: 40 })], { updatedAt: 2, xpEarnedToday: 40, xpEarnedTodayDate: '2026-12-22' });
    expect(mergeProgress(a, b)).toMatchObject({ xp: 60, xpEarnedToday: 40 });
  });

  it('counts a puzzle solved on the other device, once', () => {
    const puzzle = { xp: 50, puzzleSolvedDate: '2026-12-22', xpEarnedToday: 50, xpEarnedTodayDate: '2026-12-22' };
    const b = withSessions([played(2, { xpEarned: 40 })], { updatedAt: 2, xpEarnedToday: 40, xpEarnedTodayDate: '2026-12-22' });
    expect(mergeProgress(copy({ ...puzzle, updatedAt: 1 }), b))
      .toMatchObject({ xp: 90, xpEarnedToday: 90, puzzleSolvedDate: '2026-12-22' });
    // Solved on both: one puzzle, one reward.
    expect(mergeProgress(copy({ ...puzzle, updatedAt: 1 }), { ...b, ...puzzle, xp: 90 }).xp).toBe(90);
  });
});

describe('streak', () => {
  const run = (days: number[], streak: number, updatedAt: number, over: Partial<ProgressSnapshot> = {}) =>
    withSessions(days.map((d) => played(d)), {
      streak, updatedAt, lastActiveDate: `${DAY}${days[days.length - 1]}`, ...over,
    });

  it('carries on through a day only the other device knew about', () => {
    // The computer last saw day 1, so playing on day 5 started it over at 1.
    const phone = run([1, 2, 3, 4], 4, 1);
    const computer = run([1, 5], 1, 2);
    expect(mergeProgress(phone, computer)).toMatchObject({ streak: 5, lastActiveDate: '2026-12-25' });
  });

  it('is not lengthened by two sessions on one day', () => {
    expect(mergeProgress(run([1, 2], 2, 1), run([1, 2], 2, 2)).streak).toBe(2);
  });

  it('stays broken when there really was a gap', () => {
    expect(mergeProgress(run([1, 2], 2, 1), run([5], 1, 2)).streak).toBe(1);
  });

  it('does not count a day a shield covered as one that was played', () => {
    // Day 3 was missed and covered: five streak days over six on the calendar.
    const phone = run([1, 2], 4, 1);
    const computer = run([1, 4], 4, 2);
    expect(mergeProgress(phone, computer).streak).toBe(5);
  });

  it('keeps a shield earned on the other device', () => {
    const phone = run([1, 2], 7, 1, { recoveryShields: 1 });
    expect(mergeProgress(phone, run([3], 1, 2)).recoveryShields).toBe(1);
  });

  it('joins the Marathon streak the same way', () => {
    const phone = run([3], 1, 1, { marathonStreak: 3, lastMarathonDate: '2026-12-23' });
    const computer = run([4], 1, 2, { marathonStreak: 1, lastMarathonDate: '2026-12-24' });
    expect(mergeProgress(phone, computer)).toMatchObject({ marathonStreak: 4, lastMarathonDate: '2026-12-24' });
  });
});

describe('levels, bests and achievements', () => {
  const best = (over = {}) => ({
    bestScore: 500, bestAccuracy: 0.8, bestAvgResponseTimeMs: 2000, stars: 2 as const, plays: 3,
    lastPlayedAt: '2026-12-21T10:00:00.000Z', ...over,
  });

  it('keeps the furthest unlock, and the level chosen last', () => {
    const a = withSessions([played(1)], {
      updatedAt: 1,
      exerciseLevels: {
        stroop: { highestUnlocked: 4, currentLevel: 4 }, pattern: { highestUnlocked: 3, currentLevel: 3 },
      },
    });
    const b = withSessions([played(2)], {
      updatedAt: 2,
      exerciseLevels: {
        stroop: { highestUnlocked: 3, currentLevel: 3 }, pattern: { highestUnlocked: 3, currentLevel: 1 },
      },
    });
    expect(mergeProgress(a, b).exerciseLevels).toEqual({
      stroop: { highestUnlocked: 4, currentLevel: 4 }, pattern: { highestUnlocked: 3, currentLevel: 1 },
    });
  });

  it('takes the best of both, and counts every play', () => {
    const a = withSessions([played(1)], {
      updatedAt: 1, bestPerLevel: { stroop: { 2: best({ bestScore: 900, bestAvgResponseTimeMs: 1500, plays: 4 }) } },
    });
    const b = withSessions([played(2)], {
      updatedAt: 2, bestPerLevel: { stroop: { 2: best({ bestAccuracy: 1, stars: 3, plays: 4 }) } },
    });
    expect(mergeProgress(a, b).bestPerLevel.stroop![2]).toMatchObject({
      bestScore: 900, bestAccuracy: 1, bestAvgResponseTimeMs: 1500, stars: 3, plays: 5,
    });
  });

  it('keeps achievements from both, without doubles', () => {
    const at = '2026-12-21T10:00:00.000Z';
    const a = withSessions([played(1)], {
      updatedAt: 1, unlockedAchievements: [{ id: 'first_workout', unlockedAt: at }, { id: 'streak_3', unlockedAt: at }],
    });
    const b = withSessions([played(2)], {
      updatedAt: 2, unlockedAchievements: [{ id: 'first_workout', unlockedAt: at }, { id: 'streak_7', unlockedAt: at }],
    });
    expect(mergeProgress(a, b).unlockedAchievements.map((u) => u.id).sort())
      .toEqual(['first_workout', 'streak_3', 'streak_7']);
  });
});

describe('sharing research data', () => {
  const off = { researchConsent: false };
  const on = { researchConsent: true };

  it('stays off when it was turned off on the other device', () => {
    // This device is the newer one, but it never touched the setting.
    const here = withSessions([played(2)], { ...on, updatedAt: 20 });
    const there = withSessions([played(1)], { ...off, updatedAt: 10 });
    expect(mergeProgress(here, there, on).researchConsent).toBe(false);
    // Even when that's the only thing the other device did.
    expect(mergeProgress(here, { ...here, ...off, updatedAt: 10 }, on).researchConsent).toBe(false);
  });

  it('follows this device when it was changed here', () => {
    const here = withSessions([played(1)], { ...off, updatedAt: 10 });
    const there = withSessions([played(2)], { ...on, updatedAt: 20 });
    expect(mergeProgress(here, there, on).researchConsent).toBe(false);
  });
});
