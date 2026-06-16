import {
  CognitiveDomain,
  Difficulty,
  ExerciseSource,
  ExerciseType,
  InteractionKind,
  SessionResult,
} from '../types';
import { getEngine } from './engines';

// ─── Analytics schema (the data-science dataset) ──────────────────────────────
//
// Pure builders for the per-session / per-question log. Kept free of stores and
// side effects (Firebase, AsyncStorage) so they're trivially unit-testable; the
// eventLogStore owns persistence + cloud upload and re-exports these.

export interface QuestionLog {
  index: number;
  prompt: string;
  correctAnswer: string;
  userAnswer: string | null;
  isCorrect: boolean;
  responseTimeMs: number;
  parTimeMs: number;
  difficulty: Difficulty;
  pointsEarned: number;
}

export interface SessionLog {
  id: string;
  startedAt: string;        // ISO
  completedAt: string;      // ISO
  date: string;             // YYYY-MM-DD (local)
  hourOfDay: number;        // 0–23 local
  dayOfWeek: number;        // 0 (Sun) – 6 (Sat)
  source: ExerciseSource;
  exerciseType: ExerciseType;
  domain: CognitiveDomain;
  interaction: InteractionKind;
  startDifficulty: Difficulty;
  accuracy: number;         // 0–1
  totalScore: number;
  xpEarned: number;
  avgResponseTimeMs: number;
  totalDurationMs: number;
  questionCount: number;
  correctCount: number;
  questions: QuestionLog[];
}

/** For sessions that don't go through the game screen (baseline, puzzle, benchmark). */
export interface ManualSessionInput {
  source: ExerciseSource;
  exerciseType: ExerciseType;
  domain: CognitiveDomain;
  interaction: InteractionKind;
  startDifficulty: Difficulty;
  startedAtMs: number;
  questions: QuestionLog[];
}

function localParts(d: Date) {
  return {
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    hourOfDay: d.getHours(),
    dayOfWeek: d.getDay(),
  };
}

function newId(startedAtMs: number): string {
  return `${startedAtMs}-${Math.floor(Math.random() * 100000)}`;
}

/** Build a rich, flat-friendly log entry from a finished game session. */
export function buildSessionLog(
  result: SessionResult,
  source: ExerciseSource,
  startedAtMs: number
): SessionLog {
  const meta = getEngine(result.exerciseType).meta;
  const { date, hourOfDay, dayOfWeek } = localParts(new Date(result.completedAt));
  return {
    id: newId(startedAtMs),
    startedAt: new Date(startedAtMs).toISOString(),
    completedAt: result.completedAt,
    date,
    hourOfDay,
    dayOfWeek,
    source,
    exerciseType: result.exerciseType,
    domain: meta.domain,
    interaction: meta.interaction,
    startDifficulty: result.difficulty,
    accuracy: result.accuracy,
    totalScore: result.totalScore,
    xpEarned: result.xpEarned,
    avgResponseTimeMs: result.avgResponseTimeMs,
    totalDurationMs: result.totalDurationMs,
    questionCount: result.questions.length,
    correctCount: result.questions.filter((q) => q.isCorrect).length,
    questions: result.questions.map((q, i) => ({
      index: i,
      prompt: q.question.prompt ?? q.question.displayText,
      correctAnswer: q.correctAnswerLabel,
      userAnswer: q.userAnswerLabel,
      isCorrect: q.isCorrect,
      responseTimeMs: q.responseTimeMs,
      parTimeMs: q.parTimeMs,
      difficulty: q.difficulty,
      pointsEarned: q.pointsEarned,
    })),
  };
}

/** Build a log entry from a manually-assembled set of questions. */
export function manualToSessionLog(input: ManualSessionInput): SessionLog {
  const now = new Date();
  const { date, hourOfDay, dayOfWeek } = localParts(now);
  const correctCount = input.questions.filter((q) => q.isCorrect).length;
  const rts = input.questions.map((q) => q.responseTimeMs).filter((n) => n > 0);
  return {
    id: newId(input.startedAtMs),
    startedAt: new Date(input.startedAtMs).toISOString(),
    completedAt: now.toISOString(),
    date,
    hourOfDay,
    dayOfWeek,
    source: input.source,
    exerciseType: input.exerciseType,
    domain: input.domain,
    interaction: input.interaction,
    startDifficulty: input.startDifficulty,
    accuracy: input.questions.length ? correctCount / input.questions.length : 0,
    totalScore: input.questions.reduce((s, q) => s + q.pointsEarned, 0),
    xpEarned: 0,
    avgResponseTimeMs: rts.length ? Math.round(rts.reduce((a, b) => a + b, 0) / rts.length) : 0,
    totalDurationMs: now.getTime() - input.startedAtMs,
    questionCount: input.questions.length,
    correctCount,
    questions: input.questions,
  };
}
