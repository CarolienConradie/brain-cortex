import type { SessionRecord } from '../store/progressStore';
import { CognitiveDomain } from '../types';
import { DailyWorkout } from '../types/workout';

// ─── Shared date helpers ──────────────────────────────────────────────────────

function dateStrFromOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shortDayLabel(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString('en', { weekday: 'short' });
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DayStats {
  label: string;         // 'Mon', 'Tue', …
  date: string;          // YYYY-MM-DD
  sessions: number;
  totalScore: number;
  avgScore: number;
  avgAccuracy: number;   // 0–1
  avgResponseMs: number;
  xpEarned: number;
}

export interface WeekSummary {
  totalSessions: number;
  totalXP: number;
  avgAccuracy: number;  // 0–1
  avgScore: number;
  activeDays: number;
  accuracyDelta: number | null;  // % change vs previous 7 days
  scoreDelta: number | null;
}

export interface CategoryStat {
  category: string;
  count: number;
  label: string;
}

export interface DomainSessionStat {
  domain: CognitiveDomain;
  sessions: number;
  avgAccuracy: number;   // 0–1
  avgScore: number;
}

// ─── 7-day daily breakdown ────────────────────────────────────────────────────

export function getLast7DayStats(history: SessionRecord[]): DayStats[] {
  return Array.from({ length: 7 }, (_, i) => {
    const daysAgo = 6 - i;
    const date = dateStrFromOffset(daysAgo);
    const label = shortDayLabel(daysAgo);
    const sessions = history.filter((r) => r.date === date);
    if (sessions.length === 0) {
      return { label, date, sessions: 0, totalScore: 0, avgScore: 0, avgAccuracy: 0, avgResponseMs: 0, xpEarned: 0 };
    }
    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
    return {
      label,
      date,
      sessions: sessions.length,
      totalScore: sessions.reduce((s, r) => s + r.totalScore, 0),
      avgScore: Math.round(avg(sessions.map((r) => r.totalScore))),
      avgAccuracy: avg(sessions.map((r) => r.accuracy)),
      avgResponseMs: Math.round(avg(sessions.map((r) => r.avgResponseTimeMs))),
      xpEarned: sessions.reduce((s, r) => s + r.xpEarned, 0),
    };
  });
}

// ─── Per-session chart points (last N sessions) ───────────────────────────────

export function getAccuracyPoints(history: SessionRecord[], n = 15): Array<{ x: number; y: number }> {
  return history.slice(-n).map((r, i) => ({
    x: i + 1,
    y: Math.round(r.accuracy * 100),
  }));
}

export function getResponseTimePoints(history: SessionRecord[], n = 15): Array<{ x: number; y: number }> {
  return history.slice(-n).map((r, i) => ({
    x: i + 1,
    y: parseFloat((r.avgResponseTimeMs / 1000).toFixed(2)),
  }));
}

export function getScorePoints(history: SessionRecord[], n = 15): Array<{ x: number; y: number }> {
  return history.slice(-n).map((r, i) => ({
    x: i + 1,
    y: r.totalScore,
  }));
}

// ─── Week summary + delta ─────────────────────────────────────────────────────

export function getWeekSummary(history: SessionRecord[]): WeekSummary {
  const today = dateStrFromOffset(0);
  const day7 = dateStrFromOffset(6);
  const day14 = dateStrFromOffset(13);

  const thisWeek = history.filter((r) => r.date >= day7 && r.date <= today);
  const lastWeek = history.filter((r) => r.date >= day14 && r.date < day7);

  const avg = (arr: number[]) =>
    arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

  const thisAccuracy = avg(thisWeek.map((r) => r.accuracy));
  const lastAccuracy = avg(lastWeek.map((r) => r.accuracy));
  const thisScore = avg(thisWeek.map((r) => r.totalScore));
  const lastScore = avg(lastWeek.map((r) => r.totalScore));

  const pctDelta = (curr: number, prev: number): number | null => {
    if (prev === 0 || lastWeek.length === 0) return null;
    return Math.round(((curr - prev) / prev) * 100);
  };

  const activeDays = new Set(thisWeek.map((r) => r.date)).size;

  return {
    totalSessions: thisWeek.length,
    totalXP: thisWeek.reduce((s, r) => s + r.xpEarned, 0),
    avgAccuracy: thisAccuracy,
    avgScore: Math.round(thisScore),
    activeDays,
    accuracyDelta: pctDelta(thisAccuracy, lastAccuracy),
    scoreDelta: pctDelta(thisScore, lastScore),
  };
}

// ─── Category breakdown ───────────────────────────────────────────────────────

export function getCategoryBreakdown(
  workouts: Record<string, DailyWorkout>
): CategoryStat[] {
  const counts: Record<string, number> = {};
  Object.values(workouts).forEach((w) =>
    w.exercises.filter((e) => e.completed).forEach((e) => {
      counts[e.category] = (counts[e.category] ?? 0) + 1;
    })
  );
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, count]) => ({
      category: cat,
      count,
      label: cat.charAt(0).toUpperCase() + cat.slice(1),
    }));
}

// ─── Learned training time (for smart reminders) ─────────────────────────────

/** The hour (0–23) the user trains most often; falls back to 7pm. */
export function suggestReminderHour(history: SessionRecord[]): number {
  if (history.length === 0) return 19;
  const counts = new Array(24).fill(0);
  history.forEach((r) => {
    const h = new Date(r.completedAt).getHours();
    if (!Number.isNaN(h)) counts[h] += 1;
  });
  let best = 19;
  let bestCount = -1;
  counts.forEach((c, h) => {
    if (c > bestCount) { bestCount = c; best = h; }
  });
  return bestCount <= 0 ? 19 : best;
}

// ─── Per-domain session breakdown (counts & accuracy from history) ────────────

export function getDomainSessionStats(history: SessionRecord[]): DomainSessionStat[] {
  const groups: Partial<Record<CognitiveDomain, SessionRecord[]>> = {};
  history.forEach((r) => {
    (groups[r.domain] ??= []).push(r);
  });
  const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  return (Object.entries(groups) as [CognitiveDomain, SessionRecord[]][]).map(([domain, recs]) => ({
    domain,
    sessions: recs.length,
    avgAccuracy: avg(recs.map((r) => r.accuracy)),
    avgScore: Math.round(avg(recs.map((r) => r.totalScore))),
  }));
}

// ─── Per-domain speed trend ("am I getting faster?") ──────────────────────────

export interface DomainSpeedTrend {
  domain: CognitiveDomain;
  baselineMs: number;   // avg response time over your first sessions in this domain
  recentMs: number;     // avg response time over your most recent sessions
  pctFaster: number;    // positive = faster than baseline, negative = slower
  enough: boolean;      // true once there's enough data to judge a trend
}

const SPEED_TREND_WINDOW = 3;     // sessions averaged at each end
const SPEED_TREND_MIN = 5;        // minimum sessions in a domain before judging

/**
 * Compares your most recent sessions against your earliest ones, per domain, to
 * answer "am I getting faster?". Uses session avg response time; the two windows
 * never overlap (we require >= SPEED_TREND_MIN sessions). Ordered fastest-
 * improving first; domains without enough data come last.
 */
export function getDomainSpeedTrends(history: SessionRecord[]): DomainSpeedTrend[] {
  const groups: Partial<Record<CognitiveDomain, SessionRecord[]>> = {};
  history.forEach((r) => {
    (groups[r.domain] ??= []).push(r);
  });
  const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

  return (Object.entries(groups) as [CognitiveDomain, SessionRecord[]][])
    .map(([domain, recs]) => {
      const sorted = [...recs].sort((a, b) => (a.completedAt < b.completedAt ? -1 : 1));
      const enough = sorted.length >= SPEED_TREND_MIN;
      const baseline = sorted.slice(0, SPEED_TREND_WINDOW);
      const recent = sorted.slice(-SPEED_TREND_WINDOW);
      const baselineMs = Math.round(avg(baseline.map((r) => r.avgResponseTimeMs)));
      const recentMs = Math.round(avg(recent.map((r) => r.avgResponseTimeMs)));
      const pctFaster = baselineMs > 0 ? ((baselineMs - recentMs) / baselineMs) * 100 : 0;
      return { domain, baselineMs, recentMs, pctFaster, enough };
    })
    .sort((a, b) => {
      if (a.enough !== b.enough) return a.enough ? -1 : 1;
      return b.pctFaster - a.pctFaster;
    });
}

