import { getDomainSpeedTrends } from '../analyticsHelpers';
import type { SessionRecord } from '../../store/progressStore';
import type { CognitiveDomain } from '../../types';

function mk(domain: CognitiveDomain, dayOffset: number, avgResponseTimeMs: number): SessionRecord {
  const d = new Date(2026, 0, 1 + dayOffset);
  const iso = d.toISOString();
  return {
    date: iso.slice(0, 10),
    exerciseType: 'multiplication',
    domain,
    accuracy: 0.8,
    avgResponseTimeMs,
    totalScore: 1000,
    xpEarned: 100,
    difficulty: 'medium',
    completedAt: iso,
  };
}

describe('getDomainSpeedTrends', () => {
  it('marks a domain with too few sessions as not enough data', () => {
    const history = [mk('speed', 0, 5000), mk('speed', 1, 4800)];
    const [trend] = getDomainSpeedTrends(history);
    expect(trend.domain).toBe('speed');
    expect(trend.enough).toBe(false);
  });

  it('reports faster (positive pctFaster) when recent sessions beat the first ones', () => {
    // 6 sessions: starts slow (~6s), ends fast (~3s)
    const history = [6000, 5800, 5500, 3500, 3200, 3000].map((ms, i) => mk('speed', i, ms));
    const [trend] = getDomainSpeedTrends(history);
    expect(trend.enough).toBe(true);
    expect(trend.recentMs).toBeLessThan(trend.baselineMs);
    expect(trend.pctFaster).toBeGreaterThan(0);
  });

  it('reports slower (negative pctFaster) when recent sessions are worse', () => {
    const history = [3000, 3200, 3500, 5500, 5800, 6000].map((ms, i) => mk('memory', i, ms));
    const [trend] = getDomainSpeedTrends(history);
    expect(trend.enough).toBe(true);
    expect(trend.pctFaster).toBeLessThan(0);
  });

  it('orders domains with enough data before those without', () => {
    const improving = [6000, 5800, 5500, 3500, 3200, 3000].map((ms, i) => mk('speed', i, ms));
    const sparse = [mk('memory', 0, 4000), mk('memory', 1, 3900)];
    const trends = getDomainSpeedTrends([...sparse, ...improving]);
    expect(trends[0].domain).toBe('speed');
    expect(trends[0].enough).toBe(true);
    expect(trends[trends.length - 1].enough).toBe(false);
  });

  it('is robust to an unsorted history (uses completedAt order)', () => {
    const shuffled = [
      mk('speed', 5, 3000),
      mk('speed', 0, 6000),
      mk('speed', 3, 3500),
      mk('speed', 1, 5800),
      mk('speed', 4, 3200),
      mk('speed', 2, 5500),
    ];
    const [trend] = getDomainSpeedTrends(shuffled);
    expect(trend.recentMs).toBeLessThan(trend.baselineMs); // earliest are slow, latest fast
  });
});
