import {
  CognitiveDomain,
  Difficulty,
  ExerciseQuestion,
  ExerciseType,
  InteractionKind,
} from '../../types';
import { WorkoutCategory } from '../../types/workout';

/** Static descriptor for an exercise type — drives catalog, scheduler, and UI. */
export interface ExerciseMeta {
  type: ExerciseType;
  title: string;
  description: string;
  icon: string;
  domain: CognitiveDomain;
  category: WorkoutCategory;
  interaction: InteractionKind;
}

/**
 * The contract every exercise type implements. The game screen, scheduler, and
 * scoring layer all talk to exercises through this interface — never to a
 * concrete exercise type. Adding a new exercise means implementing this once
 * and registering it in the engine registry.
 */
export interface ExerciseEngine {
  meta: ExerciseMeta;

  /** Generate `count` questions at the given difficulty. */
  generate(difficulty: Difficulty, count: number): ExerciseQuestion[];

  /** Generate a single question at the given difficulty (for adaptive sessions). */
  generateOne(difficulty: Difficulty): ExerciseQuestion;

  /** Per-question "par" time in ms — the reference for scaling speed points (not a limit). */
  parTimeMs(difficulty: Difficulty): number;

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
  studyDurationMs?(difficulty: Difficulty): number;
}
