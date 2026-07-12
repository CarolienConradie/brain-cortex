// Streak arithmetic. Pure — no store, no side effects. All the "did today
// count, did we bank a shield" reasoning lives here.

const SHIELD_INTERVAL = 7;     // one shield banked every N consecutive days
const MAX_BANKED_SHIELDS = 2;

/** +10% XP per streak day, capped at +100% (streak ≥ 10). */
export function applyStreakBonus(baseXP: number, streak: number): number {
  const multiplier = 1 + Math.min(streak - 1, 9) * 0.1;
  return Math.round(baseXP * multiplier);
}

export interface StreakUpdate {
  streak: number;
  recoveryShields: number;
}

/**
 * Given the previous streak state and today/yesterday's dates, return the
 * updated streak + banked-shield counts after registering "user was active
 * today." Idempotent on same-day repeats.
 */
export function nextStreakAfterActivity(prev: {
  streak: number;
  recoveryShields: number;
  lastActiveDate: string | null;
  today: string;
  yesterday: string;
}): StreakUpdate {
  if (prev.lastActiveDate === prev.today) {
    return { streak: prev.streak, recoveryShields: prev.recoveryShields };
  }
  if (prev.lastActiveDate === null || prev.lastActiveDate === prev.yesterday) {
    const streak = prev.streak + 1;
    const recoveryShields =
      streak % SHIELD_INTERVAL === 0
        ? Math.min(MAX_BANKED_SHIELDS, prev.recoveryShields + 1)
        : prev.recoveryShields;
    return { streak, recoveryShields };
  }
  // Missed one or more days — reset to a fresh streak of 1.
  return { streak: 1, recoveryShields: prev.recoveryShields };
}

/**
 * Streak-break recovery: called at cold-start after an idle day. If a shield
 * is banked, "burn it" by pretending yesterday was active (streak stays);
 * otherwise the streak resets. Returns null if no adjustment is needed.
 */
export function resolveStreakBreak(prev: {
  streak: number;
  recoveryShields: number;
  lastActiveDate: string | null;
  today: string;
  yesterday: string;
}): { lastActiveDate?: string; streak?: number; recoveryShields?: number } | null {
  if (!prev.lastActiveDate) return null;
  if (prev.lastActiveDate === prev.today || prev.lastActiveDate === prev.yesterday) return null;
  if (prev.recoveryShields > 0) {
    return { lastActiveDate: prev.yesterday, recoveryShields: prev.recoveryShields - 1 };
  }
  return { streak: 0 };
}
