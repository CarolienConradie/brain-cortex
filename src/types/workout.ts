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
  /**
   * The exercise's level at the time this workout was generated, when the
   * exercise has a registered progression. Drives the engine's vector
   * (operand range, hint level, etc.) during the session and lets the level
   * ladder reflect this play. Absent for legacy/scaffold-only exercises.
   */
  level?: number;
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
