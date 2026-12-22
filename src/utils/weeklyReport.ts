import type { CognitiveDomain } from '../types';
import type { SessionRecord } from '../store/progressStore';
import { creditsOf, SessionCredit } from './sessionCredit';

/**
 * A week-over-week snapshot the app can show in a weekly summary card or
 * push notification. Everything here is derived from `SessionRecord`s alone,
 * so no schema changes are needed to ship it.
 *
 * Vocabulary:
 *   - "this week"  = the 7-day window ending `today` (inclusive)
 *   - "last week"  = the 7-day window immediately before that
 */

export interface WeeklySummary {
  sessionsThisWeek: number;
  sessionsLastWeek: number;
  minutesThisWeek: number;
  minutesLastWeek: number;
  avgAccuracyThisWeek: number;    // 0–1
  avgAccuracyLastWeek: number;    // 0–1
  /** Domain the player invested the most sessions in this week (or null). */
  topDomain: CognitiveDomain | null;
  /**
   * The most improved domain (biggest positive accuracy delta vs last week).
   * Absent when the player didn't play the same domain in both weeks.
   */
  mostImprovedDomain: CognitiveDomain | null;
  mostImprovedDelta: number;      // percentage points, 0–100
  /** A single presentable one-liner suitable for a notification or hero stat. */
  headline: string;
}

// ─── Date helpers ────────────────────────────────────────────────────────────

/** Days between two YYYY-MM-DD strings (a - b). Positive when a is later. */
function daysBetween(a: string, b: string): number {
  const dA = new Date(`${a}T00:00:00`);
  const dB = new Date(`${b}T00:00:00`);
  return Math.round((dA.getTime() - dB.getTime()) / (1000 * 60 * 60 * 24));
}

// ─── Report builder ──────────────────────────────────────────────────────────

export function buildWeeklySummary(input: {
  history: readonly SessionRecord[];
  today: string;
  /** Total session duration is optional on SessionRecord, fall back to this
   *  assumed value for records without one so a summary is always plausible. */
  assumedSessionMs?: number;
}): WeeklySummary {
  const assumed = input.assumedSessionMs ?? 90_000; // 1.5 min typical
  const thisWeek = input.history.filter((r) => {
    const d = daysBetween(input.today, r.date);
    return d >= 0 && d <= 6;
  });
  const lastWeek = input.history.filter((r) => {
    const d = daysBetween(input.today, r.date);
    return d >= 7 && d <= 13;
  });

  const avgAccuracy = (rs: readonly SessionCredit[]) =>
    rs.length === 0 ? 0 : rs.reduce((s, r) => s + r.accuracy, 0) / rs.length;

  // Prefer the real duration. Records written before it was stored fall back
  // to the assumption, better than dropping them from the total, but the
  // whole point is that new sessions report what actually happened rather
  // than a plausible-looking guess.
  const minutesOf = (rs: readonly SessionRecord[]) => {
    const totalMs = rs.reduce((sum, r) => sum + (r.totalDurationMs ?? assumed), 0);
    return Math.round(totalMs / 60_000);
  };

  const sessionsByDomain = (rs: readonly SessionRecord[]): Record<string, SessionCredit[]> => {
    const out: Record<string, SessionCredit[]> = {};
    for (const r of creditsOf(rs)) (out[r.domain] ??= []).push(r);
    return out;
  };

  const thisByDomain = sessionsByDomain(thisWeek);
  const lastByDomain = sessionsByDomain(lastWeek);

  // Top domain by session count in this week (ties broken by insertion order).
  const topEntry = Object.entries(thisByDomain).sort((a, b) => b[1].length - a[1].length)[0];
  const topDomain = (topEntry?.[0] as CognitiveDomain | undefined) ?? null;

  // Most improved: only compare domains played in both weeks so a "delta" from
  // 0 (didn't play last week) doesn't fake an improvement.
  let mostImprovedDomain: CognitiveDomain | null = null;
  let mostImprovedDelta = 0;
  for (const [domain, rs] of Object.entries(thisByDomain)) {
    const lastRs = lastByDomain[domain];
    if (!lastRs || lastRs.length === 0) continue;
    const delta = (avgAccuracy(rs) - avgAccuracy(lastRs)) * 100;
    if (delta > mostImprovedDelta) {
      mostImprovedDelta = delta;
      mostImprovedDomain = domain as CognitiveDomain;
    }
  }

  const accThis = avgAccuracy(thisWeek);
  const accLast = avgAccuracy(lastWeek);

  // Headline chooses the most vivid true statement we can make. Priority:
  //   1. Most improved domain (concrete + motivating)
  //   2. Overall accuracy trend
  //   3. Session count vs last week
  //   4. Bare session count (no comparison possible)
  let headline: string;
  if (mostImprovedDomain && mostImprovedDelta >= 5) {
    headline = `Your ${mostImprovedDomain} accuracy grew ${Math.round(mostImprovedDelta)} points this week`;
  } else if (accLast > 0 && Math.abs(accThis - accLast) >= 0.05) {
    const arrow = accThis > accLast ? 'up' : 'down';
    const pts = Math.round(Math.abs(accThis - accLast) * 100);
    headline = `Accuracy ${arrow} ${pts} points vs last week`;
  } else if (lastWeek.length > 0 && thisWeek.length !== lastWeek.length) {
    const delta = thisWeek.length - lastWeek.length;
    const verb = delta > 0 ? 'more' : 'fewer';
    headline = `${Math.abs(delta)} ${verb} sessions than last week`;
  } else if (thisWeek.length > 0) {
    headline = `${thisWeek.length} session${thisWeek.length === 1 ? '' : 's'} this week`;
  } else {
    headline = `No sessions this week. Pick one to restart`;
  }

  return {
    sessionsThisWeek: thisWeek.length,
    sessionsLastWeek: lastWeek.length,
    minutesThisWeek: minutesOf(thisWeek),
    minutesLastWeek: minutesOf(lastWeek),
    avgAccuracyThisWeek: accThis,
    avgAccuracyLastWeek: accLast,
    topDomain,
    mostImprovedDomain,
    mostImprovedDelta,
    headline,
  };
}
