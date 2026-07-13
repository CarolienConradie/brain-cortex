import { useCallback } from 'react';
import { useProgressStore } from '../store/progressStore';
import { todayStr } from '../store/progress/dates';

export interface RestDayState {
  /** Banked shields the player currently has. */
  shields: number;
  /** True when the player has a shield AND hasn't already trained or rested today. */
  canRest: boolean;
  /** Attempt to spend a shield to cover today. Returns true on success. */
  takeRestDay: () => boolean;
}

/**
 * Screen-facing rest-day state. Bundles everything a "Rest today" UI element
 * needs into a single hook so consumers don't have to reach into the store.
 */
export function useRestDay(): RestDayState {
  const shields = useProgressStore((s) => s.recoveryShields);
  const lastActiveDate = useProgressStore((s) => s.lastActiveDate);
  const takeRestDay = useProgressStore((s) => s.takeRestDay);
  const canRest = shields > 0 && lastActiveDate !== todayStr();
  return {
    shields,
    canRest,
    takeRestDay: useCallback(() => takeRestDay(), [takeRestDay]),
  };
}
