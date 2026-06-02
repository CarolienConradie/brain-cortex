import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DailyWorkout, AssignedExercise } from '../types/workout';
import { planWorkout, getTodayDateStr, PlanParams } from '../utils/workoutScheduler';

export type WorkoutMode = 'quick' | 'full';
export const MODE_COUNT: Record<WorkoutMode, number> = { quick: 3, full: 5 };

type TodaysWorkoutParams = Omit<PlanParams, 'dateStr'>;

interface WorkoutState {
  workouts: Record<string, DailyWorkout>;
  mode: WorkoutMode;
  setMode: (mode: WorkoutMode) => void;
  getTodaysWorkout: (params: TodaysWorkoutParams) => DailyWorkout;
  markExerciseComplete: (date: string, exerciseId: string, score?: number) => void;
}

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    (set, get) => ({
      workouts: {},
      mode: 'full',

      setMode: (mode) => set({ mode }),

      getTodaysWorkout: (params) => {
        const date = getTodayDateStr();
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
