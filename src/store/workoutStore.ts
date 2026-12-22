import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SessionResult } from '../types';
import { DailyWorkout, AssignedExercise } from '../types/workout';
import { planWorkout, PlanParams } from '../utils/workoutScheduler';
import { todayStr } from '../utils/dates';

/** One balanced daily set, one exercise per cognitive domain. */
export const DAILY_WORKOUT_COUNT = 5;

type TodaysWorkoutParams = Omit<PlanParams, 'dateStr'>;

interface WorkoutState {
  workouts: Record<string, DailyWorkout>;
  getTodaysWorkout: (params: TodaysWorkoutParams) => DailyWorkout;
  markExerciseComplete: (date: string, exerciseId: string, result: SessionResult) => void;
  /** Clear all workout data (e.g. on sign-out). */
  reset: () => void;
}

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    (set, get) => ({
      workouts: {},

      reset: () => set({ workouts: {} }),

      getTodaysWorkout: (params) => {
        const date = todayStr();
        const existing = get().workouts[date];
        const anyCompleted = existing?.exercises.some((e) => e.completed) ?? false;

        // Reuse today's workout unless the requested size changed and nothing
        // has been completed yet (e.g. the user just switched Quick ⇄ Full).
        if (existing && (existing.exercises.length === params.count || anyCompleted)) {
          return existing;
        }

        const exercises = planWorkout({ dateStr: date, ...params });
        const workout: DailyWorkout = {
          date,
          exercises,
          generatedAt: new Date().toISOString(),
        };
        set((state) => {
          // Keep only the most recent ~2 weeks of workouts (dates sort chronologically).
          const merged = { ...state.workouts, [date]: workout };
          const kept = Object.keys(merged).sort().slice(-14);
          const pruned: Record<string, DailyWorkout> = {};
          kept.forEach((d) => { pruned[d] = merged[d]; });
          return { workouts: pruned };
        });
        return workout;
      },

      markExerciseComplete: (date: string, exerciseId: string, result: SessionResult) => {
        set((state) => {
          const workout = state.workouts[date];
          if (!workout) return state;
          const exercises = workout.exercises.map((ex): AssignedExercise =>
            ex.id === exerciseId
              ? { ...ex, completed: true, completedAt: new Date().toISOString(), score: result.totalScore, result }
              : ex
          );
          return {
            workouts: {
              ...state.workouts,
              [date]: { ...workout, exercises },
            },
          };
        });
      },
    }),
    {
      name: 'workout-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
