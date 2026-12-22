import { assignedLaunch } from '../launchParams';

describe('assignedLaunch', () => {
  it('carries the level the plan assigned, so the session counts toward it', () => {
    // "Next exercise" on Results used to leave it out.
    expect(assignedLaunch({
      id: '2026-08-28-1', templateId: 't', title: '', description: '', category: 'memory',
      exerciseType: 'memory-sequence', difficulty: 'medium', level: 4,
      durationMinutes: 3, xpReward: 10, icon: '', completed: false,
    }, '2026-08-28')).toEqual({
      session: { kind: 'mix', exerciseType: 'memory-sequence', level: 4 },
      assigned: { date: '2026-08-28', exerciseId: '2026-08-28-1' },
    });
  });
});
