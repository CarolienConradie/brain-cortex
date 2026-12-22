import type { CognitiveDomain, Difficulty, ExerciseQuestion, ExerciseType, InteractionKind } from '../../types';
import { getAvailableEngines, ExerciseEngine } from '../../utils/engines';
import { DOMAIN_ORDER } from '../../constants/domains';
import { ManualSessionInput, questionText } from '../../utils/sessionLog';

/**
 * The short, fixed quizzes outside normal training: the first-run baseline and
 * the weekly check-in. Which exercises they can ask, and what they record.
 *
 * Both ask a set script at one difficulty and never adapt. They were separate
 * copies of the same screen, so when a new exercise broke both of them, only
 * the baseline was fixed, and the check-in stayed stuck at its ninth question.
 */

/** Interaction kinds the quiz screen can draw. A subset of the game screen's. */
export const QUIZ_INTERACTIONS: InteractionKind[] = [
  'numeric-input',
  'multiple-choice',
  'sequence-recall',
];

/**
 * Exercises a quiz can ask.
 *
 * Beyond what the screen can draw there's a measurement reason: a briefly
 * flashed task like Wide Vision needs instruction to mean anything. Asked cold,
 * it would measure confusion rather than attention. Stroop covers attention.
 */
export function quizEngines(): ExerciseEngine[] {
  return getAvailableEngines().filter((e) => QUIZ_INTERACTIONS.includes(e.meta.interaction));
}

/** One exercise per domain, the same one every time, for the weekly check-in. */
export function checkInEngines(): ExerciseEngine[] {
  const engines = quizEngines();
  return DOMAIN_ORDER.flatMap((d) => engines.find((e) => e.meta.domain === d) ?? []);
}

export interface QuizItem {
  engine: ExerciseEngine;
  question: ExerciseQuestion;
}

export function buildQuiz(
  engines: ExerciseEngine[],
  difficulty: Difficulty,
  questionsEach: number,
): QuizItem[] {
  return engines.flatMap((engine) =>
    engine.generate(difficulty, questionsEach).map((question) => ({ engine, question })),
  );
}

export interface QuizAnswer extends QuizItem {
  rawAnswer: string;
  isCorrect: boolean;
  responseTimeMs: number;
}

export interface QuizDomainResult {
  domain: CognitiveDomain;
  /** 0–1 */
  accuracy: number;
  avgResponseTimeMs: number;
}

/** How each domain went, in the usual domain order. */
export function resultsByDomain(answers: readonly QuizAnswer[]): QuizDomainResult[] {
  return DOMAIN_ORDER.flatMap((domain) => {
    const mine = answers.filter((a) => a.engine.meta.domain === domain);
    if (mine.length === 0) return [];
    return [{
      domain,
      accuracy: mine.filter((a) => a.isCorrect).length / mine.length,
      avgResponseTimeMs: Math.round(
        mine.reduce((sum, a) => sum + a.responseTimeMs, 0) / mine.length,
      ),
    }];
  });
}

/** The quiz as event-log sessions, one per exercise it asked. */
export function quizSessions(input: {
  source: 'baseline' | 'benchmark';
  difficulty: Difficulty;
  startedAtMs: number;
  answers: readonly QuizAnswer[];
}): ManualSessionInput[] {
  const { source, difficulty, startedAtMs, answers } = input;
  const types = [...new Set(answers.map((a): ExerciseType => a.engine.meta.type))];
  return types.map((exerciseType) => {
    const mine = answers.filter((a) => a.engine.meta.type === exerciseType);
    const { engine } = mine[0];
    return {
      source,
      exerciseType,
      domain: engine.meta.domain,
      interaction: engine.meta.interaction,
      startDifficulty: difficulty,
      startedAtMs,
      questions: mine.map((a, index) => ({
        index,
        prompt: questionText(a.question),
        correctAnswer: engine.correctAnswerLabel(a.question),
        userAnswer: engine.formatUserAnswer(a.rawAnswer),
        isCorrect: a.isCorrect,
        responseTimeMs: a.responseTimeMs,
        // The baseline is untimed: the time is kept, but there's no par for it.
        parTimeMs: source === 'baseline' ? 0 : engine.parTimeMs(difficulty),
        difficulty,
        pointsEarned: 0,
      })),
    };
  });
}
