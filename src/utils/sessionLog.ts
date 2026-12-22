import {
  CognitiveDomain,
  Difficulty,
  ExerciseQuestion,
  ExerciseSource,
  ExerciseType,
  InteractionKind,
  SessionResult,
} from '../types';
import { toYMD } from './dates';
import { getEngine } from './engines';

// ─── Analytics schema (the data-science dataset) ──────────────────────────────
//
// Pure builders for the per-session / per-question log. Kept free of stores and
// side effects (Firebase, AsyncStorage) so they're trivially unit-testable; the
// eventLogStore owns persistence + cloud upload and re-exports these.

export interface QuestionLog {
  index: number;
  /** The question as asked, see `questionText`. */
  prompt: string;
  correctAnswer: string;
  userAnswer: string | null;
  isCorrect: boolean;
  responseTimeMs: number;
  parTimeMs: number;
  difficulty: Difficulty;
  pointsEarned: number;
  /**
   * The engine that produced this question. Marathon and Mix sessions rotate
   * engines, so without this every question in them was filed under whichever
   * exercise happened to open the session, most of the dataset, once the
   * Marathon became the daily default.
   */
  exerciseType?: ExerciseType;
  /**
   * Stimulus exposure in ms, for the briefly-flashed Useful Field of View
   * task. It is the independent variable of that paradigm, the threshold the
   * exercise exists to measure, so a log without it can't be analysed.
   */
  exposureMs?: number;
  /** Canonical times-table fact, e.g. "7x8". Lets facts be analysed per cell. */
  factKey?: string;
}

/** Where one exercise's pitch stood when a session ended. */
export interface SessionPitch {
  exerciseType: ExerciseType;
  /** The level it was asked at. */
  level: number;
  /** 0–1 within that level. */
  intensity: number;
  questionsAnswered: number;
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
  /** Level played, when the exercise has a progression. */
  level?: number;
  /** True when this was a boss round. */
  isBossRound?: boolean;
  /** Hints surfaced during the session. 0 means a no-hint completion. */
  hintsUsed?: number;
  /**
   * Where each exercise's pitch ended up. Without it two sessions at "level 5"
   * aren't comparable: one player may be at the floor of it and another at the
   * ceiling. Sessions logged before 22 December 2026 have one `calibration`
   * number instead, for the launched exercise only, and none for a Marathon.
   */
  pitches?: SessionPitch[];
  /** Distinct engines the session drew from, more than one for Marathon/Mix. */
  engines?: ExerciseType[];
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

/**
 * The question as asked: its instruction, then the question itself.
 *
 * Only the instruction used to be logged when there was one, so every
 * times-table question went into the dataset as "What is" and no item could be
 * told from another. Both parts matter: Stroop shows the same word whether it
 * asks for the ink or the word.
 */
export function questionText(question: ExerciseQuestion): string {
  return [question.prompt, question.displayText].filter(Boolean).join(' ');
}

function localParts(d: Date) {
  return {
    date: toYMD(d),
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
  startedAtMs: number,
  pitches?: SessionPitch[],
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
    level: result.level,
    isBossRound: result.isBossRound,
    hintsUsed: result.hintsUsed,
    pitches,
    engines: [...new Set(result.questions.map((q) => q.exerciseType).filter(Boolean))],
    questions: result.questions.map((q, i) => ({
      index: i,
      prompt: questionText(q.question),
      correctAnswer: q.correctAnswerLabel,
      userAnswer: q.userAnswerLabel,
      isCorrect: q.isCorrect,
      responseTimeMs: q.responseTimeMs,
      parTimeMs: q.parTimeMs,
      difficulty: q.difficulty,
      pointsEarned: q.pointsEarned,
      exerciseType: q.exerciseType,
      // Exercise-specific measures, present only where they mean something.
      exposureMs: numberOrUndefined(q.question.payload?.exposureMs),
      factKey: stringOrUndefined(q.question.payload?.factKey),
    })),
  };
}

function numberOrUndefined(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function stringOrUndefined(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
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
