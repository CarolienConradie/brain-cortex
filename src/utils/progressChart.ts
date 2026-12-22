import { toYMD, todayStr } from './dates';

export interface WeekPoint {
  weekLabel: string;
  weekStart: string;
  sessionsPlayed: number;
  avgAccuracy: number;
}

/** The Sunday of the week `weeksBack` weeks before the one containing `date`. */
function weekStart(date: string, weeksBack = 0): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() - d.getDay() - weeksBack * 7);
  return toYMD(d);
}

function formatWeekLabel(ws: string): string {
  const d = new Date(ws + 'T00:00:00');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

/** Sessions and average accuracy per week, oldest week first. */
export function buildWeeklyProgress(
  sessionHistory: { date: string; accuracy: number }[],
  weeks = 8,
  today: string = todayStr(),
): WeekPoint[] {
  return Array.from({ length: weeks }, (_, i) => {
    const start = weekStart(today, weeks - 1 - i);
    const played = sessionHistory.filter((s) => weekStart(s.date) === start);
    return {
      weekLabel: formatWeekLabel(start),
      weekStart: start,
      sessionsPlayed: played.length,
      avgAccuracy: played.length > 0
        ? played.reduce((sum, s) => sum + s.accuracy, 0) / played.length
        : 0,
    };
  });
}
