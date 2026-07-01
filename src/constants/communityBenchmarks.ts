import { CognitiveDomain } from '../types';

/**
 * Community benchmarks — *illustrative* per-domain reference points the
 * Analytics screen uses to render "vs community" comparisons. These are
 * hand-tuned approximations of typical brain-training app distributions, not
 * real telemetry. When we wire a backend the shape stays the same; we just
 * swap the constants for a fetched payload.
 *
 * Why hardcoded for now? Showing *some* comparison ("you're +12 above average
 * on Memory") is dramatically more motivating than showing nothing while we
 * wait for real data — the absolute numbers can refine later without
 * changing any UI.
 */

export interface DomainBenchmark {
  domain: CognitiveDomain;
  /** Median community score on the 0–100 brain-score scale. */
  avgScore: number;
  /**
   * Score values at each percentile of the community distribution. Used to
   * convert the player's score → an approximate percentile by linear
   * interpolation between the breakpoints.
   */
  percentiles: { p10: number; p25: number; p50: number; p75: number; p90: number };
  /** Median community response time (ms). Lower is better. */
  avgResponseTimeMs: number;
}

export const COMMUNITY_BENCHMARKS: Record<CognitiveDomain, DomainBenchmark> = {
  speed:     { domain: 'speed',     avgScore: 60, percentiles: { p10: 35, p25: 48, p50: 60, p75: 72, p90: 85 }, avgResponseTimeMs: 3500 },
  memory:    { domain: 'memory',    avgScore: 58, percentiles: { p10: 32, p25: 45, p50: 58, p75: 70, p90: 83 }, avgResponseTimeMs: 4800 },
  attention: { domain: 'attention', avgScore: 62, percentiles: { p10: 38, p25: 50, p50: 62, p75: 73, p90: 86 }, avgResponseTimeMs: 2900 },
  reasoning: { domain: 'reasoning', avgScore: 55, percentiles: { p10: 30, p25: 42, p50: 55, p75: 68, p90: 82 }, avgResponseTimeMs: 6200 },
  language:  { domain: 'language',  avgScore: 60, percentiles: { p10: 35, p25: 48, p50: 60, p75: 72, p90: 85 }, avgResponseTimeMs: 5400 },
};

/** Median of all-domain averages — used as the overall community brain-score baseline. */
export const COMMUNITY_AVG_BRAIN_SCORE = Math.round(
  Object.values(COMMUNITY_BENCHMARKS).reduce((s, b) => s + b.avgScore, 0)
  / Object.keys(COMMUNITY_BENCHMARKS).length,
);

/**
 * Map a player's score to an approximate percentile (0–99). Linear
 * interpolation between the published breakpoints — accurate enough for a
 * "you're in the top 30%" framing without pretending we have real distribution
 * data.
 */
export function scoreToPercentile(score: number, b: DomainBenchmark): number {
  const p = b.percentiles;
  const clamp = (x: number) => Math.max(1, Math.min(99, Math.round(x)));
  // Below p10
  if (score <= p.p10) return clamp(10 * (score / Math.max(1, p.p10)));
  if (score <= p.p25) return clamp(10 + 15 * ((score - p.p10) / Math.max(1, p.p25 - p.p10)));
  if (score <= p.p50) return clamp(25 + 25 * ((score - p.p25) / Math.max(1, p.p50 - p.p25)));
  if (score <= p.p75) return clamp(50 + 25 * ((score - p.p50) / Math.max(1, p.p75 - p.p50)));
  if (score <= p.p90) return clamp(75 + 15 * ((score - p.p75) / Math.max(1, p.p90 - p.p75)));
  return clamp(90 + 9 * ((score - p.p90) / Math.max(1, 100 - p.p90)));
}

/** "Top X%" framing where X = 100 - percentile, with sensible rounding. */
export function topPercent(percentile: number): number {
  return Math.max(1, Math.min(99, 100 - percentile));
}

/**
 * Compute the player's overall percentile across all played domains, weighted
 * equally. Returns null when the player hasn't played enough to ground a
 * meaningful comparison.
 */
export function overallPercentile(
  domainScores: Partial<Record<CognitiveDomain, number>>,
): number | null {
  const entries = Object.entries(domainScores) as Array<[CognitiveDomain, number]>;
  const valid = entries.filter(([, s]) => typeof s === 'number' && s > 0);
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, [d, s]) => acc + scoreToPercentile(s, COMMUNITY_BENCHMARKS[d]), 0);
  return Math.round(sum / valid.length);
}
