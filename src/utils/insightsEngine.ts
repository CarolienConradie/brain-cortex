import { CognitiveDomain } from '../types';
import type { SessionRecord, DomainStat } from '../store/progressStore';
import { DOMAIN_ORDER } from '../constants/domains';
import { creditsOf } from './sessionCredit';

/**
 * Per-domain trend and one-week projection from the user's own history.
 * Pure and deterministic, no network.
 */

export interface InsightsInput {
  domains: Record<CognitiveDomain, DomainStat>;
  baselineScores: Partial<Record<CognitiveDomain, number>>;
  history: SessionRecord[];
}

export interface DomainTrend {
  domain: CognitiveDomain;
  score: number;
  direction: 'up' | 'down' | 'flat';
  /** Projected score after ~a week of continued training (when enough data). */
  projected: number | null;
  sessions: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Least-squares slope of y over its index (per-step). */
function slope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xMean = (n - 1) / 2;
  const yMean = mean(values);
  let num = 0;
  let den = 0;
  values.forEach((y, x) => {
    num += (x - xMean) * (y - yMean);
    den += (x - xMean) ** 2;
  });
  return den === 0 ? 0 : num / den;
}

function isActive(input: InsightsInput, d: CognitiveDomain): boolean {
  return (input.domains[d]?.sessions ?? 0) > 0 || input.baselineScores[d] != null;
}

function activeDomains(input: InsightsInput): CognitiveDomain[] {
  return DOMAIN_ORDER.filter((d) => isActive(input, d));
}

// ─── Trends & forecast ────────────────────────────────────────────────────────

export function getDomainTrends(input: InsightsInput): DomainTrend[] {
  const credits = creditsOf(input.history);
  return activeDomains(input).map((domain) => {
    const stat = input.domains[domain];
    const recs = credits.filter((r) => r.domain === domain).slice(-6);
    const s = slope(recs.map((r) => r.accuracy)); // accuracy 0–1 per session
    const direction: DomainTrend['direction'] = s > 0.02 ? 'up' : s < -0.02 ? 'down' : 'flat';

    let projected: number | null = null;
    if (recs.length >= 3) {
      const recentAccPct = mean(recs.slice(-3).map((r) => r.accuracy)) * 100;
      // Score (an EMA) drifts ~60% of the way toward recent accuracy over a week.
      projected = Math.round(stat.score + (recentAccPct - stat.score) * 0.6);
      projected = Math.max(0, Math.min(100, projected));
    }
    return { domain, score: stat.score, direction, projected, sessions: stat.sessions };
  });
}
