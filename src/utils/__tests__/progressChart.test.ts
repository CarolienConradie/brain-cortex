import { buildWeeklyProgress } from '../progressChart';
import type { ExerciseType } from '../../types';

describe('buildWeeklyProgress', () => {
  const today = '2026-06-23';

  it('returns the requested number of weeks', () => {
    const result = buildWeeklyProgress([], 4, today);
    expect(result).toHaveLength(4);
  });

  it('returns 8 weeks by default', () => {
    const result = buildWeeklyProgress([], undefined, today);
    expect(result).toHaveLength(8);
  });

  it('counts sessions per week', () => {
    const history = [
      { date: '2026-06-23', accuracy: 0.9, exerciseType: 'multiplication' as ExerciseType },
      { date: '2026-06-22', accuracy: 0.8, exerciseType: 'pattern' as ExerciseType },
      { date: '2026-06-16', accuracy: 0.7, exerciseType: 'multiplication' as ExerciseType },
    ];
    const result = buildWeeklyProgress(history, 4, today);
    const currentWeek = result[result.length - 1];
    expect(currentWeek.sessionsPlayed).toBe(2);
  });

  it('averages accuracy per week', () => {
    const history = [
      { date: '2026-06-23', accuracy: 0.8, exerciseType: 'multiplication' as ExerciseType },
      { date: '2026-06-22', accuracy: 1.0, exerciseType: 'pattern' as ExerciseType },
    ];
    const result = buildWeeklyProgress(history, 2, today);
    const currentWeek = result[result.length - 1];
    expect(currentWeek.avgAccuracy).toBeCloseTo(0.9);
  });

  it('empty weeks have zero sessions and accuracy', () => {
    const result = buildWeeklyProgress([], 2, today);
    expect(result[0].sessionsPlayed).toBe(0);
    expect(result[0].avgAccuracy).toBe(0);
  });

  it('week labels are formatted as Mon DD', () => {
    const result = buildWeeklyProgress([], 1, today);
    expect(result[0].weekLabel).toMatch(/^[A-Z][a-z]{2} \d+$/);
  });
});
