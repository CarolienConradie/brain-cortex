import type {
  Difficulty,
  ExerciseQuestion,
  ExerciseType,
  QuestionResult,
  SessionResult,
  SessionSpec,
} from '../../types';
import type { NewMistake } from '../../store/mistakeStore';
import type { SessionPitch } from '../../utils/sessionLog';
import { getEngine, getEnginesForDomain, ExerciseEngine } from '../../utils/engines';
import { getProgression } from '../../utils/engines/progressions';
import { LevelSpec, getLevel, levelToLegacyDifficulty } from '../../utils/engines/levelSpec';
import { adaptiveVectorFor, stepIntensity } from '../../utils/adaptiveDifficulty';
import { buildSessionResult, scoreQuestion } from '../../utils/scoringEngine';
import { MARATHON_ROUNDS, pickMarathonAnchors } from './marathon';
import { QuestionView, viewQuestion } from './questionView';

/**
 * A training session: what to ask next, how hard, and what each answer means.
 *
 * These rules used to live in the game screen's refs, so the test that played
 * a whole session had to keep its own copy of the loop, and passed whatever the
 * screen did. Now the screen draws a session and the tests play the same one.
 *
 * A session saves nothing and reads no clock. It's told how long each answer
 * took and hands back what should be saved; see sessionStores for the saving.
 *
 * It's an object that remembers where it is, not a step from one state to the
 * next, because asking can't be repeated: drawing a question is random, and
 * marks it as recently seen.
 */
export interface Session {
  readonly spec: SessionSpec;
  /** The exercise the session is filed under. A Marathon is more than this one. */
  readonly engine: ExerciseEngine;
  /** The level being played. A Marathon has none: each exercise is at its own. */
  readonly level?: number;
  readonly levelSpec?: LevelSpec;
  readonly isBossRound: boolean;
  readonly difficulty: Difficulty;
  /** How many questions it asks in all. */
  readonly total: number;
  /** One per answered question, in order. A new array after each answer. */
  readonly results: readonly QuestionResult[];
  readonly finished: boolean;
  /**
   * The question to answer now. Draws a new one only once the last has been
   * answered, and is null when there are none left.
   */
  ask: () => AskedQuestion | null;
  /** The player asked to see the hint for the current question. */
  revealHint: () => void;
  /**
   * Answer the current question. Null when it's already been answered: two
   * taps can land before the screen redraws, and only the first one counts.
   */
  answer: (rawAnswer: string, responseTimeMs: number) => AnsweredQuestion | null;
  /** The finished session. Throws while there are questions left. */
  finish: (time: { startedAtMs: number; finishedAtMs: number }) => FinishedSession;
}

export interface AskedQuestion {
  index: number;
  engine: ExerciseEngine;
  /** The player's level in this question's exercise. */
  level: number;
  question: ExerciseQuestion;
  view: QuestionView;
  /** How long to show what has to be remembered, before asking about it. */
  studyMs?: number;
}

/** An answer, and what should be saved because of it. */
export interface AnsweredQuestion {
  asked: AskedQuestion;
  result: QuestionResult;
  /** Only for questions that came from a fixed body of facts. */
  factAttempt?: { key: string; correct: boolean; responseMs: number };
  /** Only for questions drawn from a bank item. */
  reviewOutcome?: { bucket: string; key: string; correct: boolean };
  /** Only when the answer was wrong. */
  mistake?: NewMistake;
}

export interface FinishedSession {
  result: SessionResult;
  /** Where each exercise's pitch ended up. */
  pitches: SessionPitch[];
}

export interface SessionInput {
  spec: SessionSpec;
  /** The player's level in each exercise. One they haven't played is at 1. */
  levels: Partial<Record<ExerciseType, number>>;
  /** Where the player's pitch was left, for an exercise at a level. */
  pitchOf: (exerciseType: ExerciseType, level: number) => { intensity: number; trials: number };
  /** The day it's played on, which decides a Marathon's line-up. */
  date: string;
}

/** Longer than this and the player walked away, which says nothing about speed. */
const RESPONSE_TIME_CAP_MS = 60_000;
/** Tries at drawing something other than the question just asked. */
const MAX_REDRAWS = 4;
/** What a Marathon is scored as. Its exercises are each at their own level. */
const MARATHON_DIFFICULTY: Difficulty = 'medium';

/** One exercise's place in a session. */
interface Lane {
  engine: ExerciseEngine;
  level: number;
  /** Its pitch: where in the level questions are set, 0 to 1. */
  intensity: number;
  /** Questions ever answered at this level. Sets how far the pitch moves. */
  trials: number;
  answeredNow: number;
}

export function createSession({ spec, levels, pitchOf, date }: SessionInput): Session {
  const lanes = exercisesFor(spec, date).map((engine): Lane => {
    const { type } = engine.meta;
    const launched = spec.kind !== 'marathon' && spec.exerciseType === type;
    const level = launched ? spec.level : levels[type] ?? 1;
    const { intensity, trials } = pitchOf(type, level);
    return { engine, level, intensity, trials, answeredNow: 0 };
  });
  const { engine } = lanes[0];
  const level = spec.kind === 'marathon' ? undefined : spec.level;
  const progression = getProgression(engine.meta.type);
  const levelSpec = progression && level != null ? getLevel(progression, level) : undefined;
  const isBossRound = Boolean(levelSpec?.isBoss);
  const difficulty = level == null ? MARATHON_DIFFICULTY : difficultyAt(engine, level);
  const total = level == null ? lanes.length * MARATHON_ROUNDS : questionCount(level, isBossRound);

  let results: readonly QuestionResult[] = [];
  let current: { asked: AskedQuestion; lane: Lane; parTimeMs: number; hintUsed: boolean } | null = null;
  let lastKey = '';

  return {
    spec,
    engine,
    level,
    levelSpec,
    isBossRound,
    difficulty,
    total,
    get results() { return results; },
    get finished() { return results.length >= total; },

    ask() {
      if (current) return current.asked;
      if (results.length >= total) return null;
      const index = results.length;
      const lane = lanes[index % lanes.length];
      const { type } = lane.engine.meta;
      const askedAt = difficultyAt(lane.engine, lane.level);
      const vector = adaptiveVectorFor({
        progression: getProgression(type), level: lane.level, intensity: lane.intensity,
      });

      let question = lane.engine.generateOne(askedAt, vector);
      for (let i = 0; i < MAX_REDRAWS && questionKey(question) === lastKey; i++) {
        question = lane.engine.generateOne(askedAt, vector);
      }
      lastKey = questionKey(question);

      const view = viewQuestion(lane.engine, question);
      const studied = view.interaction === 'sequence-recall' || view.interaction === 'ufov';
      current = {
        asked: {
          index,
          engine: lane.engine,
          level: lane.level,
          question,
          view,
          studyMs: studied ? lane.engine.studyDurationMs?.(askedAt, vector) : undefined,
        },
        lane,
        parTimeMs: lane.engine.parTimeMs(askedAt, vector),
        hintUsed: false,
      };
      return current.asked;
    },

    revealHint() {
      if (current) current.hintUsed = true;
    },

    answer(rawAnswer, tookMs) {
      if (!current) return null;
      const { asked, lane, parTimeMs, hintUsed } = current;
      current = null;

      const { question } = asked;
      const isCorrect = lane.engine.isCorrect(question, rawAnswer);
      const responseTimeMs = Math.min(tookMs, RESPONSE_TIME_CAP_MS);
      const streak = isCorrect ? currentStreak(results) + 1 : 0;
      const result: QuestionResult = {
        question,
        exerciseType: lane.engine.meta.type,
        userAnswerLabel: lane.engine.formatUserAnswer(rawAnswer),
        correctAnswerLabel: lane.engine.correctAnswerLabel(question),
        isCorrect,
        responseTimeMs,
        pointsEarned: scoreQuestion(isCorrect, responseTimeMs, parTimeMs, streak),
        parTimeMs,
        difficulty: difficultyAt(lane.engine, lane.level),
        hintUsed,
      };
      results = [...results, result];

      lane.intensity = stepIntensity(lane.intensity, isCorrect, lane.trials);
      lane.trials += 1;
      lane.answeredNow += 1;

      return { asked, result, ...recordsOf(result) };
    },

    finish(time) {
      if (results.length < total) {
        throw new Error(`Session has ${total - results.length} questions left`);
      }
      return {
        result: buildSessionResult([...results], engine.meta.type, difficulty, time, {
          level,
          hintsUsed: results.filter((r) => r.hintUsed).length,
          isBossRound,
        }),
        pitches: lanes.map((lane) => ({
          exerciseType: lane.engine.meta.type,
          level: lane.level,
          intensity: lane.intensity,
          questionsAnswered: lane.answeredNow,
        })),
      };
    },
  };
}

/** Correct answers in a row, up to now. */
export function currentStreak(results: readonly QuestionResult[]): number {
  let streak = 0;
  while (streak < results.length && results[results.length - 1 - streak].isCorrect) streak++;
  return streak;
}

/** The exercises a session takes turns through, the one it's filed under first. */
function exercisesFor(spec: SessionSpec, date: string): ExerciseEngine[] {
  if (spec.kind === 'marathon') return pickMarathonAnchors(date);
  const launched = getEngine(spec.exerciseType);
  if (spec.kind === 'level') return [launched];
  const siblings = getEnginesForDomain(launched.meta.domain).filter((e) => e !== launched);
  return [launched, ...siblings];
}

/**
 * Level 1 is short, so the very first session feels like a low-friction win.
 * It keeps growing past level 9 so the top of the ladder tests sustained focus
 * rather than just asking level 1 with a tighter par. A boss round is longest.
 */
function questionCount(level: number, isBoss: boolean): number {
  if (isBoss) return 15;
  if (level <= 1) return 5;
  if (level <= 3) return 7;
  if (level <= 6) return 10;
  if (level <= 9) return 12;
  return 14;
}

/** The tier XP, grades and the log know a level by. */
function difficultyAt(engine: ExerciseEngine, level: number): Difficulty {
  const progression = getProgression(engine.meta.type);
  return progression ? levelToLegacyDifficulty(progression, level) : 'medium';
}

/** What makes two questions the same one, to avoid asking it twice in a row. */
function questionKey({ id, displayText, payload }: ExerciseQuestion): string {
  // Every sequence shares one line of text, so the sequence itself tells them
  // apart. Wide Vision has no text at all, only a target and where it was.
  if (Array.isArray(payload?.sequence)) return payload.sequence.join(',');
  if (displayText) return displayText;
  if (payload?.centre != null) return `${payload.centre}:${payload.peripheral}`;
  return id;
}

const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.length > 0 ? v : undefined;

/** What an answer adds to the player's facts, review schedule and mistakes. */
function recordsOf(result: QuestionResult): Omit<AnsweredQuestion, 'asked' | 'result'> {
  const { question, isCorrect } = result;
  const factKey = text(question.payload?.factKey);
  const reviewBucket = text(question.payload?.reviewBucket);
  const reviewKey = text(question.payload?.reviewKey);
  return {
    factAttempt: factKey
      ? { key: factKey, correct: isCorrect, responseMs: result.responseTimeMs }
      : undefined,
    reviewOutcome: reviewBucket && reviewKey
      ? { bucket: reviewBucket, key: reviewKey, correct: isCorrect }
      : undefined,
    mistake: isCorrect ? undefined : {
      exerciseType: result.exerciseType,
      difficulty: result.difficulty,
      prompt: question.prompt ?? question.displayText,
      displayText: question.displayText,
      correctAnswer: result.correctAnswerLabel,
      userAnswer: result.userAnswerLabel ?? '',
      // Carried through so a later review can update the same schedule.
      reviewBucket,
      reviewKey,
    },
  };
}
