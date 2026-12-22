import type { CognitiveDomain, Difficulty } from '../../types';
import { DOMAIN_ORDER } from '../../constants/domains';

// Per-domain stats. Pure: shared by the live store and by the migration that
// upgrades old saves, which used to carry its own drifting copy.

export interface DomainStat {
  score: number;                  // 0–100 rolling EMA of accuracy in this domain
  sessions: number;               // sessions completed in this domain
  bestAccuracy: number;           // 0–1
  lastPlayed: string | null;      // YYYY-MM-DD
  adaptiveDifficulty: Difficulty; // per-domain recommended difficulty
}

export type DomainStats = Record<CognitiveDomain, DomainStat>;

const DEFAULT_SCORE = 50;

export function emptyDomainStat(): DomainStat {
  return {
    score: DEFAULT_SCORE,
    sessions: 0,
    bestAccuracy: 0,
    lastPlayed: null,
    adaptiveDifficulty: 'beginner',
  };
}

export function initDomains(): DomainStats {
  return Object.fromEntries(DOMAIN_ORDER.map((d) => [d, emptyDomainStat()])) as DomainStats;
}

/**
 * Aggregate brain score = mean of scores across "active" domains, those that
 * have been played OR calibrated via the baseline test.
 */
export function aggregateBrainScore(
  domains: DomainStats,
  baselineScores: Partial<Record<CognitiveDomain, number>> = {},
): number {
  const active = DOMAIN_ORDER.filter(
    (d) => domains[d] && (domains[d].sessions > 0 || baselineScores[d] != null),
  );
  if (active.length === 0) return DEFAULT_SCORE;
  return Math.round(active.reduce((sum, d) => sum + domains[d].score, 0) / active.length);
}

const SESSION_WEIGHT = 0.35;
/** Questions in a typical full session. A slice shorter than this counts less. */
const FULL_SESSION_QUESTIONS = 10;

/**
 * Move a domain's stats by one session, or by its slice of a Marathon. The
 * score is a weighted average, so one bad day can't wipe out weeks of work,
 * and a four-question slice moves it less than a whole session does.
 */
export function creditDomain(
  prev: DomainStat | undefined,
  credit: {
    accuracy: number;
    /** Questions in the slice, or null for a whole session. */
    questions: number | null;
  },
  today: string,
): DomainStat {
  const stat = prev ?? emptyDomainStat();
  const weight = credit.questions == null
    ? SESSION_WEIGHT
    : SESSION_WEIGHT * Math.min(1, credit.questions / FULL_SESSION_QUESTIONS);
  return {
    ...stat,
    score: Math.min(100, Math.round(stat.score * (1 - weight) + credit.accuracy * 100 * weight)),
    sessions: stat.sessions + 1,
    bestAccuracy: Math.max(stat.bestAccuracy, credit.accuracy),
    lastPlayed: today,
  };
}
