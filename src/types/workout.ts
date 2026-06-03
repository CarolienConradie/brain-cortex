import { Difficulty, ExerciseType, SessionResult } from './index';

export type WorkoutCategory = 'arithmetic' | 'memory' | 'logic' | 'focus' | 'learning';

export interface WorkoutExerciseTemplate {
  id: string;
  title: string;
  description: string;
  category: WorkoutCategory;
  exerciseType: ExerciseType;
  difficulty: Difficulty;
  durationMinutes: number;
  xpReward: number;
  icon: string;
}

export interface AssignedExercise {
  id: string;
  templateId: string;
  title: string;
  description: string;
  category: WorkoutCategory;
  exerciseType: ExerciseType;
  difficulty: Difficulty;
  durationMinutes: number;
  xpReward: number;
  icon: string;
  completed: boolean;
  completedAt?: string;
  score?: number;
  /** Full session result, stored so the exercise's stats can be re-viewed. */
  result?: SessionResult;
}

export interface DailyWorkout {
  date: string;
  exercises: AssignedExercise[];
  generatedAt: string;
}
