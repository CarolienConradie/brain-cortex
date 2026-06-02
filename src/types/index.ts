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

/** All exercise types. Only those registered in the engine registry are playable. */
export type ExerciseType = 'multiplication' | 'memory-sequence' | 'pattern' | 'reaction';

/** Cognitive domains the app trains. */
export type CognitiveDomain = 'speed' | 'memory' | 'attention' | 'reasoning' | 'language';

/** How a question is presented and answered — selects the interaction UI. */
export type InteractionKind = 'numeric-input' | 'multiple-choice' | 'sequence-recall' | 'tap-target';

export type GamePhase = 'loading' | 'countdown' | 'question' | 'feedback' | 'done';

/** Generic question shape shared by every exercise type. */
export interface ExerciseQuestion {
  id: string;
  /** Prompt shown to the user, e.g. "8 × 7". May be empty for purely visual exercises. */
  displayText: string;
  /** Options for multiple-choice / tap interactions. */
  choices?: string[];
  /** Exercise-specific payload (e.g. the sequence to recall). */
  payload?: Record<string, unknown>;
}

export interface MultiplicationQuestion extends ExerciseQuestion {
  type: 'multiplication';
  a: number;
  b: number;
  answer: number;
}

export interface QuestionResult {
  question: ExerciseQuestion;
  /** Display string of the user's answer; null if they ran out of time. */
  userAnswerLabel: string | null;
  /** Display string of the correct answer. */
  correctAnswerLabel: string;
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
