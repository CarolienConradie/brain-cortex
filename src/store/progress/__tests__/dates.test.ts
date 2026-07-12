import { todayStr, yesterdayStr } from '../dates';

describe('date helpers', () => {
  it('returns a YYYY-MM-DD string for today', () => {
    expect(todayStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('returns a YYYY-MM-DD string for yesterday', () => {
    expect(yesterdayStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('yesterday sorts before today', () => {
    expect(yesterdayStr() < todayStr()).toBe(true);
  });

  it('yesterday is exactly one day before today', () => {
    const today = new Date(`${todayStr()}T12:00:00`);
    const yesterday = new Date(`${yesterdayStr()}T12:00:00`);
    const diffHours = (today.getTime() - yesterday.getTime()) / (1000 * 60 * 60);
    expect(diffHours).toBeCloseTo(24, 0);
  });
});
