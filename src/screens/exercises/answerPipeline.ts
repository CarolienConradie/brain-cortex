import type { Difficulty, ExerciseType, QuestionResult } from '../../types';
import type { ExerciseEngine } from '../../utils/engines';
import { scoreQuestion } from '../../utils/scoringEngine';
import { stepIntensity } from '../../utils/adaptiveDifficulty';
import { stepWithinSession } from '../../utils/difficultyEngine';

/**
 * Everything that happens when a question is answered — decided in one place,
 * as data.
 *
 * This used to live inline in the game screen: scoring, streaks, the 85%
 * staircase, per-fact mastery, spaced-review outcomes, mistake recording and
 * the legacy CAT step, all interleaved with `setState` and refs. It was the
 * busiest code in the app and the only way to exercise it was to open a
 * browser and play, which is how several wiring bugs got in — a question
 * attributed to the wrong engine, a review key that was recorded but never
 * carried, a staircase that ran on sessions it shouldn't have.
 *
 * Returning the side effects as a description rather than performing them
 * keeps this pure and lets a whole session be replayed in a test. The screen's
 * job is reduced to applying what comes back.
 */

/** A mistake worth remembering, ready to hand to the mistake store. */
export interface MistakeRecord {
  exerciseType: ExerciseType;
  difficulty: Difficulty;
  prompt: string;
  displayText: string;
  correctAnswer: string;
  userAnswer: string;
  reviewBucket?: string;
  reviewKey?: string;
}

export interface AnswerOutcome {
  result: QuestionResult;
  isCorrect: boolean;
  /** Consecutive correct answers *after* this one. */
  streak: number;
  /** Recorded only for questions that came from a fixed body of facts. */
  factAttempt?: { key: string; correct: boolean; responseMs: number };
  /** Recorded only for questions drawn from a bank item. */
  reviewOutcome?: { bucket: string; key: string; correct: boolean };
  /** Present only when the answer was wrong and actually given. */
  mistake?: MistakeRecord;
  /** New staircase position, when the session is running one. */
  nextIntensity?: number;
  /** New trial count at this level, when the session is running a staircase. */
  nextTrials?: number;
  /**
   * New internal difficulty for legacy (non-level) sessions. Undefined means
   * hold — level-driven sessions keep the chosen tier all the way through.
   */
  nextDifficulty?: Difficulty;
  /** Recent-correctness window for the CAT, reset when it steps. */
  nextRecent?: boolean[];
}

export interface AnswerInput {
  engine: ExerciseEngine;
  question: QuestionResult['question'];
  /** Null when the question was skipped or timed out. */
  rawAnswer: string | null;
  responseTimeMs: number;
  parTimeMs: number;
  /** The live difficulty this question was generated at. */
  difficulty: Difficulty;
  /** Consecutive correct answers before this one. */
  streak: number;
  /** True when the session is level-driven (and so runs the staircase). */
  useVector: boolean;
  /** Marathon sessions mix engines and hold each at its own level. */
  marathon: boolean;
  /** Current staircase position within the level. */
  intensity: number;
  /** Questions answered at this level so far — sets the staircase step size. */
  trials: number;
  /** Correctness of recent answers, for the legacy CAT. */
  recent: boolean[];
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

export function resolveAnswer(input: AnswerInput): AnswerOutcome {
  const { engine, question, rawAnswer, responseTimeMs, parTimeMs, difficulty } = input;

  const answered = rawAnswer !== null;
  const isCorrect = answered && engine.isCorrect(question, rawAnswer);
  const streak = isCorrect ? input.streak + 1 : 0;
  const points = scoreQuestion(isCorrect, responseTimeMs, parTimeMs, streak);

  const factKey = asString(question.payload?.factKey);
  const reviewBucket = asString(question.payload?.reviewBucket);
  const reviewKey = asString(question.payload?.reviewKey);

  const outcome: AnswerOutcome = {
    isCorrect,
    streak,
    result: {
      question,
      // The rotating engine pool means this is not necessarily the session's
      // own type — attributing every question to that mislabels Marathon runs.
      exerciseType: engine.meta.type,
      userAnswerLabel: answered ? engine.formatUserAnswer(rawAnswer) : null,
      correctAnswerLabel: engine.correctAnswerLabel(question),
      isCorrect,
      responseTimeMs,
      pointsEarned: points,
      parTimeMs,
      difficulty,
    },
  };

  // A skipped question is not evidence about anything, so it updates no
  // mastery record — but it still counts against the session's accuracy.
  if (answered && factKey) {
    outcome.factAttempt = { key: factKey, correct: isCorrect, responseMs: responseTimeMs };
  }
  if (answered && reviewBucket && reviewKey) {
    outcome.reviewOutcome = { bucket: reviewBucket, key: reviewKey, correct: isCorrect };
  }
  if (answered && !isCorrect) {
    outcome.mistake = {
      exerciseType: engine.meta.type,
      difficulty,
      prompt: question.prompt ?? question.displayText,
      displayText: question.displayText,
      correctAnswer: engine.correctAnswerLabel(question),
      userAnswer: engine.formatUserAnswer(rawAnswer),
      // Carried through so a later review can update the same schedule.
      reviewBucket,
      reviewKey,
    };
  }

  // The 85% staircase runs on level-driven single-exercise sessions. Marathon
  // holds each engine at its own level, so there's no single scale to move on.
  if (input.useVector && !input.marathon && answered) {
    outcome.nextIntensity = stepIntensity(input.intensity, isCorrect, input.trials);
    outcome.nextTrials = input.trials + 1;
  }

  // Legacy (workout) sessions have no level, so the coarse CAT still adapts
  // the internal difficulty to keep generation tracking the player.
  if (!input.useVector) {
    const recent = [...input.recent, isCorrect];
    const stepped = stepWithinSession(difficulty, recent);
    outcome.nextDifficulty = stepped;
    outcome.nextRecent = stepped !== difficulty ? [] : recent;
  }

  return outcome;
}
