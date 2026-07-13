import { initAnalytics, track, resetAnalytics, type AnalyticsProvider } from '../index';

function mockProvider(): AnalyticsProvider & { events: any[]; reset: jest.Mock } {
  const events: any[] = [];
  return {
    events,
    track: (e) => events.push(e),
    reset: jest.fn(),
  };
}

describe('analytics', () => {
  it('forwards events to the wired provider', () => {
    const p = mockProvider();
    initAnalytics(p);
    track({ type: 'streak_extended', streak: 5 });
    expect(p.events).toEqual([{ type: 'streak_extended', streak: 5 }]);
  });

  it('never throws when the provider throws', () => {
    const p: AnalyticsProvider = {
      track: () => {
        throw new Error('provider down');
      },
    };
    initAnalytics(p);
    expect(() => track({ type: 'streak_extended', streak: 1 })).not.toThrow();
  });

  it('resetAnalytics delegates to the provider', () => {
    const p = mockProvider();
    initAnalytics(p);
    resetAnalytics();
    expect(p.reset).toHaveBeenCalled();
  });
});
