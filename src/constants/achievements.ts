// Pure achievement catalog — no React Native imports, so it's shared by the app
// and the docs site as a single source of truth.

export type AchievementId =
  | 'first_workout'
  | 'streak_3'
  | 'streak_7'
  | 'streak_30'
  | 'accuracy_90'
  | 'accuracy_100'
  | 'speed_demon'
  | 'xp_1000'
  | 'xp_5000'
  | 'level_5'
  | 'level_10'
  | 'workouts_10';

export type AchievementRarity = 'common' | 'rare' | 'epic';

export interface AchievementMeta {
  id: AchievementId;
  title: string;
  description: string;
  icon: string;
  rarity: AchievementRarity;
}

export interface UnlockedAchievement {
  id: AchievementId;
  unlockedAt: string;
}

export const ACHIEVEMENTS: Record<AchievementId, AchievementMeta> = {
  first_workout: { id: 'first_workout', title: 'First Steps',   description: 'Complete your first exercise',      icon: '🎯', rarity: 'common' },
  streak_3:      { id: 'streak_3',      title: 'On A Roll',     description: '3-day workout streak',              icon: '🔥', rarity: 'common' },
  streak_7:      { id: 'streak_7',      title: 'Week Warrior',  description: '7-day workout streak',              icon: '⚡', rarity: 'rare'   },
  streak_30:     { id: 'streak_30',     title: 'Iron Mind',     description: '30-day workout streak',             icon: '💎', rarity: 'epic'   },
  accuracy_90:   { id: 'accuracy_90',   title: 'Sharp',         description: '90% accuracy in a session',         icon: '🎯', rarity: 'common' },
  accuracy_100:  { id: 'accuracy_100',  title: 'Perfect',       description: '100% accuracy in a session',        icon: '⭐', rarity: 'rare'   },
  speed_demon:   { id: 'speed_demon',   title: 'Speed Demon',   description: 'Avg response under 2 seconds',      icon: '💨', rarity: 'rare'   },
  xp_1000:       { id: 'xp_1000',       title: 'Rising Brain',  description: 'Earn 1,000 total XP',              icon: '🏆', rarity: 'common' },
  xp_5000:       { id: 'xp_5000',       title: 'Brain Power',   description: 'Earn 5,000 total XP',              icon: '💎', rarity: 'rare'   },
  level_5:       { id: 'level_5',       title: 'Intermediate',  description: 'Reach Level 5',                     icon: '🌟', rarity: 'rare'   },
  level_10:      { id: 'level_10',      title: 'Brain Expert',  description: 'Reach Level 10',                    icon: '🔮', rarity: 'epic'   },
  workouts_10:   { id: 'workouts_10',   title: 'Dedicated',     description: 'Complete 10 exercises',             icon: '💪', rarity: 'common' },
};

export const RARITY_COLORS: Record<AchievementRarity, { bg: string; text: string; border: string }> = {
  common: { bg: '#F2F4F8', text: '#6B7280', border: '#E8ECF0' },
  rare:   { bg: '#EAE8FF', text: '#6C63FF', border: '#C4C0FF' },
  epic:   { bg: '#F3E8FF', text: '#7C3AED', border: '#D8B4FE' },
};

/** Display order for the achievement grid. */
export const ACHIEVEMENT_ORDER: AchievementId[] = [
  'first_workout',
  'workouts_10',
  'streak_3',
  'streak_7',
  'streak_30',
  'accuracy_90',
  'accuracy_100',
  'speed_demon',
  'xp_1000',
  'xp_5000',
  'level_5',
  'level_10',
];
