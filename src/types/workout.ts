import { Difficulty, ExerciseType } from './index';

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
}

export interface DailyWorkout {
  date: string;
  exercises: AssignedExercise[];
  generatedAt: string;
}
