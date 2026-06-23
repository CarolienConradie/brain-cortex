import { ExerciseType } from '../types';
import type { ExerciseLevelState } from '../store/progressMigration';

export interface WeekPoint {
  weekLabel: string;
  weekStart: string;
  sessionsPlayed: number;
  avgAccuracy: number;
  levelsGained: number;
}

function weekStart(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatWeekLabel(ws: string): string {
  const d = new Date(ws + 'T00:00:00');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

export function buildWeeklyProgress(
  sessionHistory: Array<{ date: string; accuracy: number; exerciseType: ExerciseType; level?: number }>,
  weeks = 8,
  todayStr?: string,
): WeekPoint[] {
  const today = todayStr ?? new Date().toISOString().slice(0, 10);
  const todayWs = weekStart(today);

  const weekStarts: string[] = [];
  const d = new Date(todayWs + 'T00:00:00');
  for (let i = weeks - 1; i >= 0; i--) {
    const wd = new Date(d);
    wd.setDate(wd.getDate() - i * 7);
    weekStarts.push(`${wd.getFullYear()}-${String(wd.getMonth() + 1).padStart(2, '0')}-${String(wd.getDate()).padStart(2, '0')}`);
  }

  const buckets = new Map<string, { sessions: number; accSum: number; maxLevels: Map<string, number> }>();
  for (const ws of weekStarts) {
    buckets.set(ws, { sessions: 0, accSum: 0, maxLevels: new Map() });
  }

  for (const s of sessionHistory) {
    const ws = weekStart(s.date);
    const bucket = buckets.get(ws);
    if (!bucket) continue;
    bucket.sessions++;
    bucket.accSum += s.accuracy;
    if (s.level != null) {
      const prev = bucket.maxLevels.get(s.exerciseType) ?? 0;
      if (s.level > prev) bucket.maxLevels.set(s.exerciseType, s.level);
    }
  }

  let prevTotalLevels = 0;
  return weekStarts.map((ws, i) => {
    const bucket = buckets.get(ws)!;
    let totalLevels = 0;
    bucket.maxLevels.forEach((v) => { totalLevels += v; });
    const levelsGained = i === 0 ? 0 : Math.max(0, totalLevels - prevTotalLevels);
    prevTotalLevels = totalLevels;
    return {
      weekLabel: formatWeekLabel(ws),
      weekStart: ws,
      sessionsPlayed: bucket.sessions,
      avgAccuracy: bucket.sessions > 0 ? bucket.accSum / bucket.sessions : 0,
      levelsGained,
    };
  });
}
