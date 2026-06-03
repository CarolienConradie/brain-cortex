import { CognitiveDomain } from '../types';
import type { SessionRecord, DomainStat } from '../store/progressStore';
import { DOMAIN_META, DOMAIN_ORDER } from '../constants/domains';

/**
 * Local "Brain Coach" analysis — pure, deterministic, no network. Detects
 * weaknesses, projects trends, and produces ranked, human-readable coaching
 * insights from the user's real data.
 *
 * This is the data layer a future LLM coach will narrate: feed these structured
 * findings (plus history) to Claude as context rather than re-deriving them.
 */

export interface InsightsInput {
  domains: Record<CognitiveDomain, DomainStat>;
  baselineScores: Partial<Record<CognitiveDomain, number>>;
  history: SessionRecord[];
  streak: number;
}

export interface DomainTrend {
  domain: CognitiveDomain;
  score: number;
  direction: 'up' | 'down' | 'flat';
  /** Projected score after ~a week of continued training (when enough data). */
  projected: number | null;
  sessions: number;
}

export interface CoachInsight {
  id: string;
  icon: string;
  title: string;
  body: string;
  tone: 'focus' | 'win' | 'nudge' | 'info';
  domain?: CognitiveDomain;
  priority: number;
}

export interface PrimaryFocus {
  domain: CognitiveDomain;
  score: number;
  projected: number | null;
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

function daysSince(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const then = new Date(y, m - 1, d).getTime();
  const today = new Date();
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.round((todayMid - then) / 86_400_000);
}

function isActive(input: InsightsInput, d: CognitiveDomain): boolean {
  return (input.domains[d]?.sessions ?? 0) > 0 || input.baselineScores[d] != null;
}

function activeDomains(input: InsightsInput): CognitiveDomain[] {
  return DOMAIN_ORDER.filter((d) => isActive(input, d));
}

// ─── Trends & forecast ────────────────────────────────────────────────────────

export function getDomainTrends(input: InsightsInput): DomainTrend[] {
  return activeDomains(input).map((domain) => {
    const stat = input.domains[domain];
    const recs = input.history.filter((r) => r.domain === domain).slice(-6);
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

// ─── Weakest-domain focus ──────────────────────────────────────────────────────

export function getPrimaryFocus(input: InsightsInput): PrimaryFocus | null {
  const active = activeDomains(input);
  if (active.length === 0) return null;
  const trends = getDomainTrends(input);
  const byScore = [...active].sort((a, b) => input.domains[a].score - input.domains[b].score);
  const domain = byScore[0];
  const trend = trends.find((t) => t.domain === domain);
  return { domain, score: input.domains[domain].score, projected: trend?.projected ?? null };
}

// ─── Speed delta (this week vs last week) ─────────────────────────────────────

function speedImprovementPct(history: SessionRecord[]): number | null {
  const today = new Date();
  const dayMs = 86_400_000;
  const within = (r: SessionRecord, from: number, to: number) => {
    const [y, m, d] = r.date.split('-').map(Number);
    const t = new Date(y, m - 1, d).getTime();
    const base = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    return t > base - from * dayMs && t <= base - to * dayMs;
  };
  const thisWeek = history.filter((r) => within(r, 7, 0)).map((r) => r.avgResponseTimeMs);
  const lastWeek = history.filter((r) => within(r, 14, 7)).map((r) => r.avgResponseTimeMs);
  if (thisWeek.length === 0 || lastWeek.length === 0) return null;
  const a = mean(lastWeek);
  const b = mean(thisWeek);
  if (a === 0) return null;
  return Math.round(((a - b) / a) * 100); // positive = faster now
}

// ─── Ranked coaching insights ─────────────────────────────────────────────────

export function getCoachInsights(input: InsightsInput): CoachInsight[] {
  const insights: CoachInsight[] = [];
  const active = activeDomains(input);
  if (active.length === 0) return insights;

  const trends = getDomainTrends(input);
  const trendOf = (d: CognitiveDomain) => trends.find((t) => t.domain === d);

  // Focus — weakest active domain
  const focus = getPrimaryFocus(input);
  if (focus) {
    const meta = DOMAIN_META[focus.domain];
    insights.push({
      id: 'focus',
      icon: meta.icon,
      title: `Focus on ${meta.label}`,
      body:
        `It's your lowest domain at ${focus.score}` +
        (focus.projected && focus.projected > focus.score
          ? ` — a few sessions could lift it to ~${focus.projected}.`
          : '.'),
      tone: 'focus',
      domain: focus.domain,
      priority: 100,
    });
  }

  // Biggest gain vs baseline
  let bestDelta = 0;
  let bestDomain: CognitiveDomain | null = null;
  for (const d of active) {
    const base = input.baselineScores[d];
    if (base != null) {
      const delta = input.domains[d].score - base;
      if (delta > bestDelta) { bestDelta = delta; bestDomain = d; }
    }
  }
  if (bestDomain && bestDelta >= 5) {
    const meta = DOMAIN_META[bestDomain];
    insights.push({
      id: 'improved',
      icon: '🎉',
      title: `${meta.label} is climbing`,
      body: `Up ${bestDelta} points from your baseline. Keep it up!`,
      tone: 'win',
      domain: bestDomain,
      priority: 80,
    });
  }

  // Trending up (recent accuracy slope)
  const up = trends
    .filter((t) => t.direction === 'up' && t.domain !== bestDomain && t.sessions >= 3)
    .sort((a, b) => b.score - a.score)[0];
  if (up) {
    const meta = DOMAIN_META[up.domain];
    insights.push({
      id: 'trending',
      icon: '📈',
      title: `${meta.label} trending up`,
      body: `Your recent accuracy is rising${up.projected ? ` — heading toward ~${up.projected}.` : '.'}`,
      tone: 'win',
      domain: up.domain,
      priority: 70,
    });
  }

  // Rotation nudge — a domain left untrained
  let stalest: { domain: CognitiveDomain; days: number } | null = null;
  for (const d of active) {
    const days = daysSince(input.domains[d].lastPlayed);
    if (days != null && days >= 4 && (!stalest || days > stalest.days)) {
      stalest = { domain: d, days };
    }
  }
  if (stalest) {
    const meta = DOMAIN_META[stalest.domain];
    insights.push({
      id: 'rotation',
      icon: '🌀',
      title: `${meta.label} needs a refresh`,
      body: `No ${meta.label} training in ${stalest.days} days — give it a quick session.`,
      tone: 'nudge',
      domain: stalest.domain,
      priority: 60,
    });
  }

  // Streak
  if (input.streak >= 3) {
    insights.push({
      id: 'streak',
      icon: '🔥',
      title: `${input.streak}-day streak`,
      body: `Train today to keep your streak alive.`,
      tone: 'win',
      priority: 50,
    });
  }

  // Speed
  const spd = speedImprovementPct(input.history);
  if (spd != null && spd >= 5) {
    insights.push({
      id: 'speed',
      icon: '⚡',
      title: 'Faster reactions',
      body: `You're answering about ${spd}% quicker than last week.`,
      tone: 'win',
      priority: 40,
    });
  }

  return insights.sort((a, b) => b.priority - a.priority);
}
