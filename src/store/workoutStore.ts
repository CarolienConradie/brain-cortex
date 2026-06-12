import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SessionResult, ExerciseType, ExerciseQuestion } from '../types';
import { DailyWorkout, AssignedExercise } from '../types/workout';
import { planWorkout, getTodayDateStr, PlanParams } from '../utils/workoutScheduler';
import { getEnginesForDomain, getEngine } from '../utils/engines';

/** One balanced daily set — one exercise per cognitive domain. */
export const DAILY_WORKOUT_COUNT = 5;

/** Puzzle of the Day configuration — a timed, multi-step bonus challenge. */
export const PUZZLE_QUESTION_COUNT = 4;
export const PUZZLE_TIME_MS = 60_000;          // overall countdown to solve them all
export const PUZZLE_XP_PER_CORRECT = 20;
export const PUZZLE_PERFECT_BONUS = 20;        // extra for clearing all of them

/** One sub-puzzle inside the daily challenge. */
export interface PuzzleStep {
  exerciseType: ExerciseType;
  question: ExerciseQuestion;
}

/**
 * A standalone, timed reasoning challenge refreshed once per day, worth bonus
 * XP. Several harder reasoning steps the player races a clock to solve.
 */
export interface DailyPuzzle {
  date: string;
  steps: PuzzleStep[];
}

type TodaysWorkoutParams = Omit<PlanParams, 'dateStr'>;

interface WorkoutState {
  workouts: Record<string, DailyWorkout>;
  dailyPuzzle: DailyPuzzle | null;
  getTodaysWorkout: (params: TodaysWorkoutParams) => DailyWorkout;
  ensureDailyPuzzle: () => DailyPuzzle;
  markExerciseComplete: (date: string, exerciseId: string, result: SessionResult) => void;
  /** Clear all workout data (e.g. on sign-out). */
  reset: () => void;
}

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    (set, get) => ({
      workouts: {},
      dailyPuzzle: null,

      reset: () => set({ workouts: {}, dailyPuzzle: null }),

      ensureDailyPuzzle: () => {
        const date = getTodayDateStr();
        const existing = get().dailyPuzzle;
        // Regenerate for a new day, or if an older single-question puzzle is cached.
        if (existing && existing.date === date && Array.isArray(existing.steps)) return existing;

        // A timed challenge of several harder reasoning steps, mixing the
        // reasoning games so each step feels different.
        const engines = getEnginesForDomain('reasoning');
        const pool = engines.length > 0 ? engines : [getEngine('pattern')];
        const steps: PuzzleStep[] = [];
        for (let i = 0; i < PUZZLE_QUESTION_COUNT; i++) {
          const engine = pool[i % pool.length];
          steps.push({ exerciseType: engine.meta.type, question: engine.generateOne('hard') });
        }
        const puzzle: DailyPuzzle = { date, steps };
        set({ dailyPuzzle: puzzle });
        return puzzle;
      },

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
