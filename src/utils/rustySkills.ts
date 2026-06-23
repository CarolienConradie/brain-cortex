import { ExerciseType } from '../types';
import { getProgressedExerciseTypes, getProgression } from './engines/progressions';
import { getEngine } from './engines';
import type { ExerciseLevelState } from '../store/progressMigration';

export interface RustySkill {
  exerciseType: ExerciseType;
  daysSinceLastPlay: number;
  currentLevel: number;
  icon: string;
  title: string;
}

const RUSTY_THRESHOLD_DAYS = 5;

export function findRustySkills(
  sessionHistory: Array<{ exerciseType: ExerciseType; date: string }>,
  exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>>,
  todayStr: string,
  limit = 3,
): RustySkill[] {
  const todayMs = Date.parse(todayStr);
  if (isNaN(todayMs)) return [];

  const lastPlayed = new Map<ExerciseType, string>();
  for (const s of sessionHistory) {
    const prev = lastPlayed.get(s.exerciseType);
    if (!prev || s.date > prev) lastPlayed.set(s.exerciseType, s.date);
  }

  const rusty: RustySkill[] = [];
  for (const type of getProgressedExerciseTypes()) {
    const levelState = exerciseLevels[type];
    if (!levelState || levelState.highestUnlocked <= 1) continue;

    const last = lastPlayed.get(type);
    if (!last) continue;

    const daysSince = Math.floor((todayMs - Date.parse(last)) / 86_400_000);
    if (daysSince < RUSTY_THRESHOLD_DAYS) continue;

    const engine = getEngine(type);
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
