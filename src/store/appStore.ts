import { create } from 'zustand';
import { DashboardExercise, DailyStats } from '../types';

interface AppState {
  todayExercises: DashboardExercise[];
  dailyStats: DailyStats;
  xpGoal: number;
  setExerciseCompleted: (id: string) => void;
  resetDaily: () => void;
}

const MOCK_EXERCISES: DashboardExercise[] = [
  {
    id: '1',
    title: 'Pattern Match',
    description: 'Identify repeating visual patterns under time pressure.',
    category: 'focus',
    durationMinutes: 3,
    difficulty: 'easy',
    xpReward: 40,
    completed: true,
    iconName: '🎯',
  },
  {
    id: '2',
    title: 'Word Recall',
    description: 'Memorise a sequence of words and recall them in order.',
    category: 'memory',
    durationMinutes: 5,
    difficulty: 'medium',
    xpReward: 60,
    completed: false,
    iconName: '📝',
  },
  {
    id: '3',
    title: 'Number Chains',
    description: 'Complete arithmetic chains as quickly as possible.',
    category: 'logic',
    durationMinutes: 4,
    difficulty: 'medium',
    xpReward: 55,
    completed: false,
    iconName: '🔢',
  },
  {
    id: '4',
    title: 'Speed Read',
    description: 'Read passages and answer comprehension questions.',
    category: 'language',
    durationMinutes: 6,
    difficulty: 'hard',
    xpReward: 80,
    completed: false,
    iconName: '📖',
  },
];

export const useAppStore = create<AppState>((set) => ({
  todayExercises: MOCK_EXERCISES,
  xpGoal: 300,

  dailyStats: {
    date: new Date().toISOString(),
    brainScore: 84,
    xpEarned: 40,
    exercisesCompleted: 1,
    streakDay: 12,
  },

  setExerciseCompleted: (id: string) =>
    set((state) => ({
      todayExercises: state.todayExercises.map((ex) =>
        ex.id === id ? { ...ex, completed: true } : ex
      ),
      dailyStats: {
        ...state.dailyStats,
        xpEarned:
          state.dailyStats.xpEarned +
          (state.todayExercises.find((e) => e.id === id)?.xpReward ?? 0),
        exercisesCompleted: state.dailyStats.exercisesCompleted + 1,
      },
    })),

  resetDaily: () =>
    set((state) => ({
      todayExercises: state.todayExercises.map((ex) => ({ ...ex, completed: false })),
      dailyStats: {
        date: new Date().toISOString(),
        brainScore: 50,
        xpEarned: 0,
        exercisesCompleted: 0,
        streakDay: state.dailyStats.streakDay,
      },
    })),
}));
