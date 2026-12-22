import type { RootStackParamList } from '../../types';
import type { AssignedExercise } from '../../types/workout';

/**
 * Open an exercise from the day's plan, mixed with the others in its domain.
 *
 * Home and Results both do this, and used to put it together by hand. "Next
 * exercise" on Results left out the level, so the same exercise that counted
 * toward the ladder from Home didn't when reached from there.
 */
export function assignedLaunch(
  exercise: AssignedExercise,
  date: string,
): RootStackParamList['ExerciseGame'] {
  return {
    session: { kind: 'mix', exerciseType: exercise.exerciseType, level: exercise.level ?? 1 },
    assigned: { date, exerciseId: exercise.id },
  };
}
