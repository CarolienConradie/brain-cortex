import { useMemo } from 'react';
import { useProgressStore } from '../store/progressStore';
import { todayStr } from '../store/progress/dates';
import { buildWeeklySummary, WeeklySummary } from '../utils/weeklyReport';

/**
 * Screen-facing weekly summary. Reads session history from the store and
 * memoises the derived summary so a re-render of the consumer doesn't rebuild
 * the report unless the history actually changed.
 *
 * Usage:
 *   const summary = useWeeklySummary();
 *   <Text>{summary.headline}</Text>
 */
export function useWeeklySummary(): WeeklySummary {
  const history = useProgressStore((s) => s.sessionHistory);
  return useMemo(() => buildWeeklySummary({ history, today: todayStr() }), [history]);
}
