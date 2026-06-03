import { getPrimaryFocus, getDomainTrends, getCoachInsights } from '../insightsEngine';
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

describe('getPrimaryFocus', () => {
  it('returns the weakest active domain', () => {
    const focus = getPrimaryFocus({
      domains: mkDomains({ memory: { score: 30 }, speed: { score: 80 } }),
      baselineScores: {},
      history: [],
      streak: 0,
    });
    expect(focus?.domain).toBe('memory');
  });

  it('returns null when no domains are active', () => {
    const domains = mkDomains();
    DOMAIN_ORDER.forEach((d) => (domains[d].sessions = 0));
    expect(getPrimaryFocus({ domains, baselineScores: {}, history: [], streak: 0 })).toBeNull();
  });
});

describe('getDomainTrends', () => {
  it('detects an upward trend and projects a score', () => {
    const history = [mkRec('speed', 0.4), mkRec('speed', 0.6), mkRec('speed', 0.85)];
    const trends = getDomainTrends({ domains: mkDomains(), baselineScores: {}, history, streak: 0 });
    const speed = trends.find((t) => t.domain === 'speed');
    expect(speed?.direction).toBe('up');
    expect(speed?.projected).not.toBeNull();
  });

  it('detects a downward trend', () => {
    const history = [mkRec('memory', 0.9), mkRec('memory', 0.6), mkRec('memory', 0.3)];
    const trends = getDomainTrends({ domains: mkDomains(), baselineScores: {}, history, streak: 0 });
    expect(trends.find((t) => t.domain === 'memory')?.direction).toBe('down');
  });
});

describe('getCoachInsights', () => {
  it('leads with a focus insight on the weakest domain', () => {
    const insights = getCoachInsights({
      domains: mkDomains({ memory: { score: 20 } }),
      baselineScores: {},
      history: [],
      streak: 0,
    });
    expect(insights[0].tone).toBe('focus');
    expect(insights[0].domain).toBe('memory');
  });

  it('includes a streak insight once the streak is long enough', () => {
    const insights = getCoachInsights({
      domains: mkDomains(),
      baselineScores: {},
      history: [],
      streak: 5,
    });
    expect(insights.some((i) => i.id === 'streak')).toBe(true);
  });

  it('surfaces gains versus the baseline', () => {
    const insights = getCoachInsights({
      domains: mkDomains({ speed: { score: 80 } }),
      baselineScores: { speed: 50 },
      history: [],
      streak: 0,
    });
    expect(insights.some((i) => i.id === 'improved' && i.domain === 'speed')).toBe(true);
  });

  it('returns nothing when no domains are active', () => {
    const domains = mkDomains();
    DOMAIN_ORDER.forEach((d) => (domains[d].sessions = 0));
    expect(getCoachInsights({ domains, baselineScores: {}, history: [], streak: 0 })).toHaveLength(0);
  });
});
