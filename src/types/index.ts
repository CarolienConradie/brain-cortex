// ─── Navigation ──────────────────────────────────────────────────────────────

export type RootStackParamList = {
  Auth: undefined;
  Baseline: undefined;
  Main: undefined;
  Gallery: undefined;
  Puzzle: undefined;
  Benchmark: undefined;
  TimesTables: undefined;
  BrainHealth: undefined;
  Mistakes: undefined;
  ExerciseGame: {
    session: SessionSpec;
    /** The slot in the day's plan this fills, when it was started from one. */
    assigned?: AssignedSlot;
  };
  Results: {
    sessionResult: SessionResult;
    /** The day's plan it was played from, to offer the next exercise in it. */
    workoutDate?: string;
    /** True when re-viewing a past result (no recording, no "next exercise"). */
    review?: boolean;
  };
};

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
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

// ─── Game Engine ──────────────────────────────────────────────────────────────

export type Difficulty = 'beginner' | 'easy' | 'medium' | 'hard';

/** All exercise types. Only those registered in the engine registry are playable. */
export type ExerciseType =
  | 'ufov'
  | 'times-tables'
  | 'multiplication'
  | 'addition'
  | 'mental-math'
  | 'memory-sequence'
  | 'number-memory'
  | 'word-list-recall'
  | 'pattern'
  | 'odd-one-out'
  | 'equation-fix'
  | 'focus-count'
  | 'odd-symbol'
  | 'stroop'
  | 'word-match'
  | 'spelling'
  | 'analogies'
  | 'sentence-fix';

/** Cognitive domains the app trains. */
export type CognitiveDomain = 'speed' | 'memory' | 'attention' | 'reasoning' | 'language';

/** What to play: one of the three kinds of session. See GLOSSARY.md. */
export type SessionSpec =
  | { kind: 'level' | 'mix'; exerciseType: ExerciseType; level: number }
  | { kind: 'marathon' };

/** One exercise in one day's plan. */
export interface AssignedSlot {
  date: string;
  exerciseId: string;
}

/** Where a session was launched from (for analytics). */
export type ExerciseSource = 'workout' | 'train' | 'coach' | 'puzzle' | 'baseline' | 'benchmark' | 'marathon';

/** How a question is presented and answered, selects the interaction UI. */
export type InteractionKind =
  | 'numeric-input'
  | 'multiple-choice'
  | 'sequence-recall'
  | 'tap-target'
  /**
   * Useful Field of View: a briefly-flashed display followed by a mask, then a
   * two-part answer (what was at fixation, and where the peripheral target
   * was). See utils/engines/ufov.
   */
  | 'ufov';

export type GamePhase = 'loading' | 'countdown' | 'study' | 'question' | 'feedback' | 'done';

/** Generic question shape shared by every exercise type. */
export interface ExerciseQuestion {
  id: string;
  /** Prompt shown to the user, e.g. "8 × 7". May be empty for purely visual exercises. */
  displayText: string;
  /** Optional question prompt that overrides the interaction's default (e.g. "How many 🔵?"). */
  prompt?: string;
  /** Options for multiple-choice / tap interactions. */
  choices?: string[];
  /** Exercise-specific payload (e.g. the sequence to recall). */
  payload?: Record<string, unknown>;
  /**
   * Optional per-question override of the engine's default interaction. Lets
   * an engine mix question formats inside a single session, e.g. Mental Math
   * alternates between numeric-input ("5 + 4 = ?") and multiple-choice
   * ("5 ? 4 = 9"). When unset, the screen falls back to engine.meta.interaction.
   */
  interaction?: InteractionKind;
}

export interface MultiplicationQuestion extends ExerciseQuestion {
  type: 'multiplication';
  a: number;
  b: number;
  answer: number;
}

export interface QuestionResult {
  question: ExerciseQuestion;
  /**
   * The engine that produced this question. Not always the session's own
   * exerciseType: Marathon and Mix sessions rotate engines, so attributing
   * every question to the session type silently mislabels most of them.
   */
  exerciseType: ExerciseType;
  /** Display string of the user's answer. Null only on results saved back when
   *  questions could time out. */
  userAnswerLabel: string | null;
  /** Display string of the correct answer. */
  correctAnswerLabel: string;
  isCorrect: boolean;
  /** True time taken to answer, in ms (there is no time limit). */
  responseTimeMs: number;
  pointsEarned: number;
  /** Reference "par" time used to scale speed points, not a limit. */
  parTimeMs: number;
  /** The tier of the level this question was asked at. */
  difficulty: Difficulty;
  /** True when the player asked to see its hint. */
  hintUsed?: boolean;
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
  /** Level the session was played at, when the exercise has a level progression. */
  level?: number;
  /** Number of hints the player surfaced or used. 0 = no-hint completion. */
  hintsUsed?: number;
  /** True when the session was a boss-round level. */
  isBossRound?: boolean;
}
