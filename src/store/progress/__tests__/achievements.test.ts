import { evaluateAchievements } from '../achievements';
import type { AchievementId } from '../../../constants/achievements';

const empty: ReadonlySet<AchievementId> = new Set();

const baseCtx = {
  totalExercisesCompleted: 1,
  streak: 1,
  xp: 100,
  level: 1,
  sessionAccuracy: 0.5,
  sessionAvgResponseTimeMs: 3000,
};

describe('evaluateAchievements', () => {
  it('unlocks first_workout on the very first session', () => {
    const ids = evaluateAchievements(baseCtx, empty);
    expect(ids).toContain('first_workout');
  });

  it('does not re-unlock an achievement already earned', () => {
    const ids = evaluateAchievements(baseCtx, new Set(['first_workout']));
    expect(ids).not.toContain('first_workout');
  });

  it('unlocks streak_3 at streak 3, not before', () => {
    expect(evaluateAchievements({ ...baseCtx, streak: 2 }, empty)).not.toContain('streak_3');
    expect(evaluateAchievements({ ...baseCtx, streak: 3 }, empty)).toContain('streak_3');
  });

  it('unlocks speed_demon only for realistic fast responses', () => {
    // Guard against a 0ms edge case that would falsely trigger the badge.
    expect(evaluateAchievements(
      { ...baseCtx, sessionAvgResponseTimeMs: 0 },
      empty,
    )).not.toContain('speed_demon');
    expect(evaluateAchievements(
      { ...baseCtx, sessionAvgResponseTimeMs: 1500 },
      empty,
    )).toContain('speed_demon');
  });

  it('can unlock multiple achievements in a single call', () => {
    const ids = evaluateAchievements(
      { ...baseCtx, streak: 7, xp: 1500, level: 5, sessionAccuracy: 1.0 },
      empty,
    );
    expect(ids).toEqual(expect.arrayContaining([
      'first_workout', 'streak_3', 'streak_7', 'accuracy_90', 'accuracy_100', 'xp_1000', 'level_5',
    ]));
  });

  it('preserves rule declaration order for chronological celebration', () => {
    const ids = evaluateAchievements(
      { ...baseCtx, streak: 3, sessionAccuracy: 0.95 },
      empty,
    );
    expect(ids.indexOf('first_workout')).toBeLessThan(ids.indexOf('streak_3'));
    expect(ids.indexOf('streak_3')).toBeLessThan(ids.indexOf('accuracy_90'));
  });
});
