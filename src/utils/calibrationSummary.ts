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

/**
 * A level the player has outgrown and could leave.
 */
export interface PlateauNudge {
  exerciseType: ExerciseType;
  /** The level they keep playing. */
  currentLevel: number;
  /** The highest level already open to them. */
  suggestedLevel: number;
  /** Label of the level being suggested, for the prompt. */
  suggestedLabel: string;
}

/**
 * Minimum answers at a level before "you've outgrown this" is a fair thing to
 * say. The staircase takes large steps while it is still finding its feet, so
 * a high position after a handful of questions means little.
 */
const PLATEAU_MIN_TRIALS = 25;

/** Position within a level at or above which it has nothing left to give. */
const PLATEAU_INTENSITY = 0.8;

/**
 * Spot a player stuck on a level they have finished with.
 *
 * Two things have to be true at once, and the app already knew both without
 * ever putting them together. The staircase has pushed difficulty to the top
 * of this level, meaning the level itself has no harder setting left; and a
 * higher level is already unlocked. `currentLevel` deliberately does not
 * auto-advance when someone revisited an earlier level on purpose — that
 * choice is respected — but nothing ever told them the way on was open, so
 * the two facts sat in the store unnoticed.
 *
 * Returns null when a nudge would be premature or wrong: too few answers to
 * judge, still mid-level, or nothing unlocked to move up to.
 */
export function plateauNudge(input: {
  exerciseType: ExerciseType;
  levelState: ExerciseLevelState | undefined;
  byLevel: Record<string, LevelCalibration>;
}): PlateauNudge | null {
  const progression = getProgression(input.exerciseType);
  if (!progression || !input.levelState) return null;

  const { currentLevel, highestUnlocked } = input.levelState;
  // Nothing to move up to.
  if (highestUnlocked <= currentLevel) return null;

  const calibration = input.byLevel[`${input.exerciseType}:${currentLevel}`];
  if (!calibration) return null;
  if (calibration.trials < PLATEAU_MIN_TRIALS) return null;
  if (calibration.intensity < PLATEAU_INTENSITY) return null;

  const suggested = getLevel(progression, highestUnlocked);
  if (!suggested) return null;

  return {
    exerciseType: input.exerciseType,
    currentLevel,
    suggestedLevel: highestUnlocked,
    suggestedLabel: suggested.label,
  };
}
