import { SessionRecord } from '../store/progressStore';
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

// ─── Improvement insight strings ──────────────────────────────────────────────

export interface Insight {
  icon: string;
  text: string;
  positive: boolean;
}

export function deriveInsights(
  history: SessionRecord[],
  streak: number,
  bestAccuracy: number,
  fastestMs: number
): Insight[] {
  const insights: Insight[] = [];
  if (history.length === 0) return insights;

  const summary = getWeekSummary(history);

  if (summary.accuracyDelta !== null) {
    insights.push({
      icon: summary.accuracyDelta >= 0 ? '📈' : '📉',
      text:
        summary.accuracyDelta >= 0
          ? `Accuracy up ${summary.accuracyDelta}% vs last week`
          : `Accuracy down ${Math.abs(summary.accuracyDelta)}% vs last week`,
      positive: summary.accuracyDelta >= 0,
    });
  }

  if (summary.scoreDelta !== null) {
    insights.push({
      icon: summary.scoreDelta >= 0 ? '🚀' : '⚠️',
      text:
        summary.scoreDelta >= 0
          ? `Score up ${summary.scoreDelta}% vs last week`
          : `Score down ${Math.abs(summary.scoreDelta)}% vs last week`,
      positive: summary.scoreDelta >= 0,
    });
  }

  if (streak >= 3) {
    insights.push({ icon: '🔥', text: `${streak}-day streak — keep it up!`, positive: true });
  }

  if (bestAccuracy >= 0.9) {
    insights.push({
      icon: '⭐',
      text: `Best accuracy: ${Math.round(bestAccuracy * 100)}%`,
      positive: true,
    });
  }

  if (fastestMs > 0 && fastestMs < 3000) {
    insights.push({
      icon: '⚡',
      text: `Fastest avg response: ${(fastestMs / 1000).toFixed(1)}s`,
      positive: true,
    });
  }

  return insights.slice(0, 4);
}
