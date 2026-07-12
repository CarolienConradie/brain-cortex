import type { AchievementId } from '../../constants/achievements';

export interface AchievementContext {
  totalExercisesCompleted: number;   // AFTER this session (i.e. old + 1)
  streak: number;
  xp: number;
  level: number;
  sessionAccuracy: number;
  sessionAvgResponseTimeMs: number;
}

interface Rule {
  id: AchievementId;
  when: (c: AchievementContext) => boolean;
}

// Order here is display order in `pendingAchievements` — cheapest wins first
// so the celebration reads chronologically as the player would expect.
const RULES: Rule[] = [
  { id: 'first_workout', when: (c) => c.totalExercisesCompleted >= 1 },
  { id: 'streak_3',      when: (c) => c.streak >= 3 },
  { id: 'streak_7',      when: (c) => c.streak >= 7 },
  { id: 'streak_30',     when: (c) => c.streak >= 30 },
  { id: 'accuracy_90',   when: (c) => c.sessionAccuracy >= 0.9 },
  { id: 'accuracy_100',  when: (c) => c.sessionAccuracy >= 1.0 },
  { id: 'speed_demon',   when: (c) => c.sessionAvgResponseTimeMs > 0 && c.sessionAvgResponseTimeMs < 2000 },
  { id: 'xp_1000',       when: (c) => c.xp >= 1000 },
  { id: 'xp_5000',       when: (c) => c.xp >= 5000 },
  { id: 'level_5',       when: (c) => c.level >= 5 },
  { id: 'level_10',      when: (c) => c.level >= 10 },
  { id: 'workouts_10',   when: (c) => c.totalExercisesCompleted >= 10 },
];

/**
 * Given the post-session context and the set of achievements the user has
 * already unlocked, return the IDs newly unlocked *this* session.
 */
export function evaluateAchievements(
  ctx: AchievementContext,
  alreadyUnlocked: ReadonlySet<AchievementId>,
): AchievementId[] {
  return RULES
    .filter((r) => r.when(ctx) && !alreadyUnlocked.has(r.id))
    .map((r) => r.id);
}
