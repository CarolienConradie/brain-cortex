import { ExerciseType } from '../types';
import { getProgressedExerciseTypes } from './engines/progressions';
import { getEngine } from './engines';
import type { ExerciseLevelState } from '../store/progressMigration';
import { lastPlayedByExercise, SessionPlay } from './sessionCredit';

export interface RustySkill {
  exerciseType: ExerciseType;
  daysSinceLastPlay: number;
  currentLevel: number;
  icon: string;
  title: string;
}

const RUSTY_THRESHOLD_DAYS = 5;

export function findRustySkills(
  sessionHistory: readonly SessionPlay[],
  exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>>,
  todayStr: string,
  limit = 3,
): RustySkill[] {
  const todayMs = Date.parse(todayStr);
  if (isNaN(todayMs)) return [];

  const lastPlayed = lastPlayedByExercise(sessionHistory);

  const rusty: RustySkill[] = [];
  for (const type of getProgressedExerciseTypes()) {
    // Retired exercises keep their levels, but Train no longer offers them.
    const engine = getEngine(type);
    if (engine.meta.hidden) continue;

    const levelState = exerciseLevels[type];
    if (!levelState || levelState.highestUnlocked <= 1) continue;

    const last = lastPlayed[type];
    if (!last) continue;

    const daysSince = Math.floor((todayMs - Date.parse(last)) / 86_400_000);
    if (daysSince < RUSTY_THRESHOLD_DAYS) continue;

    rusty.push({
      exerciseType: type,
      daysSinceLastPlay: daysSince,
      currentLevel: levelState.currentLevel,
      icon: engine.meta.icon,
      title: engine.meta.title,
    });
  }

  rusty.sort((a, b) => b.daysSinceLastPlay - a.daysSinceLastPlay);
  return rusty.slice(0, limit);
}
