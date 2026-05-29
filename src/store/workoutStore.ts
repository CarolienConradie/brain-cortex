import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Difficulty } from '../types';
import { DailyWorkout, AssignedExercise } from '../types/workout';
import { generateWorkoutForDate, getTodayDateStr } from '../utils/workoutScheduler';

interface WorkoutState {
  workouts: Record<string, DailyWorkout>;
  getTodaysWorkout: (adaptiveDifficulty?: Difficulty) => DailyWorkout;
  markExerciseComplete: (date: string, exerciseId: string, score?: number) => void;
}

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    (set, get) => ({
      workouts: {},

      getTodaysWorkout: (adaptiveDifficulty: Difficulty = 'medium') => {
        const date = getTodayDateStr();
        const existing = get().workouts[date];
        if (existing) return existing;

        const exercises = generateWorkoutForDate(date, adaptiveDifficulty);
        const workout: DailyWorkout = {
          date,
          exercises,
          generatedAt: new Date().toISOString(),
        };
        set((state) => ({
          workouts: { ...state.workouts, [date]: workout },
        }));
        return workout;
      },

      markExerciseComplete: (date: string, exerciseId: string, score?: number) => {
        set((state) => {
          const workout = state.workouts[date];
          if (!workout) return state;
          const exercises = workout.exercises.map((ex): AssignedExercise =>
            ex.id === exerciseId
              ? { ...ex, completed: true, completedAt: new Date().toISOString(), score }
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
