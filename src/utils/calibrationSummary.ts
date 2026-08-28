import type { ExerciseType } from '../types';
import type { LevelCalibration } from '../store/calibrationStore';
import type { ExerciseLevelState } from '../store/progressMigration';
import { getProgression } from './engines/progressions';
import { getLevel } from './engines/levelSpec';
import { getAvailableEngines } from './engines';

/**
 * Where the player currently sits inside each exercise's level — the thing the
 * 85% staircase has been quietly deciding on their behalf.
 *
 * The app tunes difficulty every session and never says so. That's fine while
 * it's working and confusing when it isn't: a player who feels an exercise has
 * got harder has no way to see that it has, or why. This turns the hidden
 * number into something legible.
 */

/** How to describe a position within a level, in plain terms. */
export type CalibrationBand = 'easing' | 'settled' | 'topping-out';

export interface CalibrationRow {
  exerciseType: ExerciseType;
  title: string;
  icon: string;
  level: number;
  levelLabel: string;
  /** 0–1 position between this level and the next. */
  intensity: number;
  /** Questions answered at this level. Low counts mean the read is provisional. */
  trials: number;
  band: CalibrationBand;
  /** True while there's too little evidence to say much. */
  provisional: boolean;
}

/** Below this many answers the staircase is still finding its feet. */
const PROVISIONAL_TRIALS = 15;

export function bandFor(intensity: number): CalibrationBand {
  if (intensity < 0.25) return 'easing';
  if (intensity > 0.8) return 'topping-out';
  return 'settled';
}

export function describeBand(band: CalibrationBand): string {
  switch (band) {
    case 'easing':
      return 'Eased back — the level is being kept gentle while you settle';
    case 'topping-out':
      return 'Near the top of this level — ready to move up';
    case 'settled':
      return 'Pitched to keep you around 85% correct';
  }
}

/**
 * Build a row per exercise the player has actually been calibrated on.
 *
 * Exercises with no calibration entry are left out rather than shown at a
 * default: a made-up position is worse than no position.
 */
export function calibrationRows(input: {
  byLevel: Record<string, LevelCalibration>;
  exerciseLevels: Partial<Record<ExerciseType, ExerciseLevelState>>;
}): CalibrationRow[] {
  const rows: CalibrationRow[] = [];

  getAvailableEngines().forEach((engine) => {
    const type = engine.meta.type;
    const progression = getProgression(type);
    if (!progression) return;

    const level = input.exerciseLevels[type]?.currentLevel ?? 1;
    const calibration = input.byLevel[`${type}:${level}`];
    if (!calibration || calibration.trials === 0) return;

    rows.push({
      exerciseType: type,
      title: engine.meta.title,
      icon: engine.meta.icon,
      level,
      levelLabel: getLevel(progression, level)?.label ?? `Level ${level}`,
      intensity: calibration.intensity,
      trials: calibration.trials,
      band: bandFor(calibration.intensity),
      provisional: calibration.trials < PROVISIONAL_TRIALS,
    });
  });

  // Closest to moving up first — that's the most actionable end of the list.
  return rows.sort((a, b) => b.intensity - a.intensity);
}
