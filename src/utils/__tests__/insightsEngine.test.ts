import { getDomainTrends } from '../insightsEngine';
import { DOMAIN_ORDER } from '../../constants/domains';
import type { DomainStat, SessionRecord } from '../../store/progressStore';
import type { CognitiveDomain } from '../../types';

function mkDomains(
  overrides: Partial<Record<CognitiveDomain, Partial<DomainStat>>> = {}
): Record<CognitiveDomain, DomainStat> {
  const base = {} as Record<CognitiveDomain, DomainStat>;
  DOMAIN_ORDER.forEach((d) => {
    base[d] = {
      score: 60,
      sessions: 1,
      bestAccuracy: 0.8,
      lastPlayed: null,
      adaptiveDifficulty: 'medium',
      ...(overrides[d] ?? {}),
    };
  });
  return base;
}

const mkRec = (domain: CognitiveDomain, accuracy: number): SessionRecord => ({
  date: '2026-06-01',
  exerciseType: 'multiplication',
  domain,
  accuracy,
  avgResponseTimeMs: 2000,
  totalScore: 800,
  xpEarned: 80,
  difficulty: 'medium',
  completedAt: '2026-06-01T00:00:00Z',
});

describe('getDomainTrends', () => {
  it('detects an upward trend and projects a score', () => {
    const history = [mkRec('speed', 0.4), mkRec('speed', 0.6), mkRec('speed', 0.85)];
    const trends = getDomainTrends({ domains: mkDomains(), baselineScores: {}, history });
    const speed = trends.find((t) => t.domain === 'speed');
    expect(speed?.direction).toBe('up');
    expect(speed?.projected).not.toBeNull();
  });

  it('detects a downward trend', () => {
    const history = [mkRec('memory', 0.9), mkRec('memory', 0.6), mkRec('memory', 0.3)];
    const trends = getDomainTrends({ domains: mkDomains(), baselineScores: {}, history });
    expect(trends.find((t) => t.domain === 'memory')?.direction).toBe('down');
  });
});
