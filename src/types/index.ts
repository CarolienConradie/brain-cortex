// ─── Navigation ──────────────────────────────────────────────────────────────

export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  ExerciseGame: {
    difficulty: Difficulty;
    exerciseType: ExerciseType;
    workoutDate?: string;
    workoutExerciseId?: string;
  };
  Results: {
    sessionResult: SessionResult;
    workoutDate?: string;
    workoutExerciseId?: string;
  };
};

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Signup: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Exercises: undefined;
  Progress: undefined;
  Profile: undefined;
};

// ─── User & App ───────────────────────────────────────────────────────────────

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  xp: number;
  level: number;
  streak: number;
  brainScore: number;
  joinedAt: string;
}

export interface DashboardExercise {
  id: string;
  title: string;
  description: string;
  category: ExerciseCategory;
  durationMinutes: number;
  difficulty: Difficulty;
  xpReward: number;
  completed: boolean;
  iconName: string;
}

export type ExerciseCategory = 'memory' | 'focus' | 'logic' | 'language' | 'creativity';

export interface DailyStats {
  date: string;
  brainScore: number;
  xpEarned: number;
  exercisesCompleted: number;
  streakDay: number;
}

// ─── Game Engine ──────────────────────────────────────────────────────────────

export type Difficulty = 'easy' | 'medium' | 'hard';
export type ExerciseType = 'multiplication';

export type GamePhase = 'loading' | 'countdown' | 'question' | 'feedback' | 'done';

export interface MultiplicationQuestion {
  id: string;
  type: ExerciseType;
  a: number;
  b: number;
  answer: number;
  /** Display string e.g. "8 × 7" */
  displayText: string;
}

export interface QuestionResult {
  question: MultiplicationQuestion;
  userAnswer: number | null;
  isCorrect: boolean;
  responseTimeMs: number;
  pointsEarned: number;
  timeLimitMs: number;
}

export interface SessionResult {
  exerciseType: ExerciseType;
  difficulty: Difficulty;
  questions: QuestionResult[];
  totalScore: number;
  /** 0–1 */
  accuracy: number;
  avgResponseTimeMs: number;
  totalDurationMs: number;
  xpEarned: number;
  completedAt: string;
}

// ─── Exercise catalogue entry (shown on ExerciseListScreen) ──────────────────

export interface ExerciseCatalogItem {
  type: ExerciseType;
  title: string;
  description: string;
  icon: string;
  category: ExerciseCategory;
  available: boolean;
}
