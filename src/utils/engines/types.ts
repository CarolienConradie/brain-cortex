import {
  CognitiveDomain,
  Difficulty,
  ExerciseQuestion,
  ExerciseType,
  InteractionKind,
} from '../../types';
import { WorkoutCategory } from '../../types/workout';
import { DifficultyVector } from './levelSpec';

/** Static descriptor for an exercise type — drives catalog, scheduler, and UI. */
export interface ExerciseMeta {
  type: ExerciseType;
  title: string;
  description: string;
  icon: string;
  domain: CognitiveDomain;
  category: WorkoutCategory;
  interaction: InteractionKind;
  /**
   * When true, this engine is excluded from the Train list and the workout
   * scheduler — but it remains registered so historical session records that
   * reference this type still render in Analytics and Results. Used to retire
   * an exercise when a successor lands (e.g. Mental Math superseded the
   * separate Addition and Multiplication drills).
   */
  hidden?: boolean;
}

/**
 * The contract every exercise type implements. The game screen, scheduler, and
 * scoring layer all talk to exercises through this interface — never to a
 * concrete exercise type. Adding a new exercise means implementing this once
 * and registering it in the engine registry.
 */
export interface ExerciseEngine {
  meta: ExerciseMeta;

  /**
   * Generate `count` questions. Engines that have migrated to the level
   * system read knobs from `vector` when provided (par time, item count,
   * etc.); legacy engines ignore it and key off `difficulty`.
   */
  generate(difficulty: Difficulty, count: number, vector?: DifficultyVector): ExerciseQuestion[];

  /** Generate a single question (for adaptive sessions). See `generate`. */
  generateOne(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion;

  /** Per-question "par" time in ms — the reference for scaling speed points (not a limit). */
  parTimeMs(difficulty: Difficulty, vector?: DifficultyVector): number;

  /** Whether the user's raw answer string is correct for this question. */
  isCorrect(question: ExerciseQuestion, rawAnswer: string): boolean;

  /** Display label for the correct answer (shown in the results breakdown). */
  correctAnswerLabel(question: ExerciseQuestion): string;

  /** Display label for the user's raw answer (shown in the results breakdown). */
  formatUserAnswer(rawAnswer: string): string;

  /**
   * Optional: for exercises with a "study then recall" flow (e.g. memory),
   * how long the study phase lasts in ms. Absent = no study phase.
   */
  studyDurationMs?(difficulty: Difficulty, vector?: DifficultyVector): number;
}
