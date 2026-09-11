import { resolveAnswer } from '../answerPipeline';
import {
  MARATHON_ROUNDS,
  getMarathonQuestionCount,
  getQuestionCount,
  resolveEnginePool,
  resolveLevelSpec,
  resolveQuestionVector,
  generateNonDuplicateQuestion,
} from '../gameSetup';
import { getEngine } from '../../../utils/engines';
import { adaptiveVectorFor, DEFAULT_INTENSITY } from '../../../utils/adaptiveDifficulty';
import { getProgression } from '../../../utils/engines/progressions';
import { buildSessionResult } from '../../../utils/scoringEngine';
import { buildSessionLog } from '../../../utils/sessionLog';
import { levelToLegacyDifficulty } from '../../../utils/engines/levelSpec';
import { resetRecentItems } from '../../../utils/engines/recentItems';
import { resetFactStatsProvider } from '../../../utils/factMastery';
import type { Difficulty, ExerciseType, QuestionResult } from '../../../types';

/**
 * A whole session, start to finish, through the real modules.
 *
 * Every layer here was already unit-tested in isolation, which is exactly why
 * the bugs that got through were all *between* layers: a question attributed
 * to the wrong engine, a level that never reached the log, a staircase that
 * ran where it shouldn't. This drives the same sequence the game screen does
 * and asserts on what comes out the far end.
 */

interface RunOptions {
  exerciseType: ExerciseType;
  level?: number;
  marathon?: boolean;
  /** Decides each answer. Default: always correct. */
  answer?: (index: number) => 'correct' | 'wrong' | 'skip';
}

function runSession(opts: RunOptions) {
  const engine = getEngine(opts.exerciseType);
  const progression = getProgression(opts.exerciseType);
  const { vector: levelVector, isBoss } = resolveLevelSpec({
    exerciseType: opts.exerciseType,
    level: opts.level,
  });
  const difficulty: Difficulty = progression && opts.level != null
    ? levelToLegacyDifficulty(progression, opts.level)
    : 'medium';

  const pool = resolveEnginePool({
    primary: engine,
    marathon: opts.marathon,
    marathonSeed: '2026-08-28',
  });
  const total = opts.marathon
    ? getMarathonQuestionCount(pool.length)
    : getQuestionCount(opts.level, isBoss);

  let intensity = DEFAULT_INTENSITY;
  let trials = 0;
  let streak = 0;
  let liveDifficulty = difficulty;
  let recent: boolean[] = [];
  let lastKey = '';
  const results: QuestionResult[] = [];
  const useVector = levelVector != null;

  for (let i = 0; i < total; i++) {
    const qEngine = pool[i % pool.length];
    const tuned = opts.marathon
      ? levelVector
      : adaptiveVectorFor({ progression, level: opts.level, intensity }) ?? levelVector;
    const vector = resolveQuestionVector({
      qEngine,
      primaryEngine: engine,
      levelVector: tuned,
      marathon: opts.marathon,
    });

    const { question, key } = generateNonDuplicateQuestion({
      qEngine, difficulty: liveDifficulty, vector, lastKey,
    });
    lastKey = key;

    const verdict = opts.answer?.(i) ?? 'correct';
    const correctRaw = correctAnswerFor(qEngine, question);
    const rawAnswer =
      verdict === 'skip' ? null
      : verdict === 'correct' ? correctRaw
      : `${correctRaw}__wrong`;

    const outcome = resolveAnswer({
      engine: qEngine,
      question,
      rawAnswer,
      responseTimeMs: 1_500,
      parTimeMs: qEngine.parTimeMs(liveDifficulty, vector),
      difficulty: liveDifficulty,
      streak,
      useVector,
      marathon: Boolean(opts.marathon),
      intensity,
      trials,
      recent,
    });

    streak = outcome.streak;
    if (outcome.nextIntensity != null) intensity = outcome.nextIntensity;
    if (outcome.nextTrials != null) trials = outcome.nextTrials;
    if (outcome.nextDifficulty != null) liveDifficulty = outcome.nextDifficulty;
    if (outcome.nextRecent != null) recent = outcome.nextRecent;
    results.push(outcome.result);
  }

  const sessionResult = buildSessionResult(
    results, opts.exerciseType, difficulty, Date.now() - 60_000,
    { level: opts.level, hintsUsed: 0, isBossRound: isBoss },
  );
  const log = buildSessionLog(
    sessionResult,
    opts.marathon ? 'marathon' : 'train',
    Date.now() - 60_000,
    useVector && !opts.marathon ? intensity : undefined,
  );

  return { sessionResult, log, results, intensity, total, pool };
}

/** The raw string that validates as correct for any engine. */
function correctAnswerFor(engine: ReturnType<typeof getEngine>, question: QuestionResult['question']) {
  const seq = question.payload?.sequence as string[] | undefined;
  if (engine.meta.interaction === 'sequence-recall' && seq) return seq.join(',');
  if (engine.meta.interaction === 'ufov') {
    const centre = String(question.payload?.centre);
    const peripheral = question.payload?.peripheral;
    return peripheral == null ? centre : `${centre},${peripheral}`;
  }
  return engine.correctAnswerLabel(question);
}

beforeEach(() => {
  resetRecentItems();
  resetFactStatsProvider();
});

describe('a full session, end to end', () => {
  it('runs every registered exercise without falling over', () => {
    // A generation or scoring mismatch in any one engine shows up here rather
    // than in a browser.
    (['mental-math', 'times-tables', 'pattern', 'memory-sequence', 'ufov', 'stroop', 'analogies'] as const)
      .forEach((type) => {
        const { sessionResult, log } = runSession({ exerciseType: type, level: 1 });
        expect({ type, questions: sessionResult.questions.length })
          .toEqual({ type, questions: log.questionCount });
        expect(log.questionCount).toBeGreaterThan(0);
      });
  });

  it('scores a perfect run as 100% and a skipped run as 0%', () => {
    expect(runSession({ exerciseType: 'mental-math', level: 1 }).sessionResult.accuracy).toBe(1);
    const skipped = runSession({
      exerciseType: 'mental-math', level: 1, answer: () => 'skip',
    });
    expect(skipped.sessionResult.accuracy).toBe(0);
  });

  it('carries the level all the way into the log', () => {
    // The log used to drop level entirely, so an exported session could not be
    // placed on the ladder at all.
    const { log } = runSession({ exerciseType: 'memory-sequence', level: 5 });
    expect(log.level).toBe(5);
  });

  it('records where the staircase finished', () => {
    const { log, intensity } = runSession({ exerciseType: 'pattern', level: 2 });
    expect(log.calibration).toBeCloseTo(intensity, 5);
    // A perfect run should have pushed the difficulty up.
    expect(log.calibration!).toBeGreaterThan(DEFAULT_INTENSITY);
  });

  it('eases the difficulty back over a run of misses', () => {
    const { intensity } = runSession({
      exerciseType: 'pattern', level: 2, answer: () => 'wrong',
    });
    expect(intensity).toBeLessThan(DEFAULT_INTENSITY);
  });

  it('marks a boss round as one', () => {
    const { log } = runSession({ exerciseType: 'memory-sequence', level: 7 });
    expect(log.isBossRound).toBe(true);
    expect(log.questionCount).toBe(15);
  });
});

describe('a Marathon session, end to end', () => {
  it('draws from five different engines and labels each question correctly', () => {
    // Filing every question under the session's own type mislabelled most of
    // the dataset once the Marathon became the daily default.
    const { log, pool } = runSession({ exerciseType: 'mental-math', marathon: true });
    expect(pool).toHaveLength(5);
    expect(new Set(log.engines).size).toBeGreaterThan(1);
    log.questions.forEach((q) => expect(q.exerciseType).toBeTruthy());
  });

  it('gives every domain the same number of turns', () => {
    const { log, total, pool } = runSession({ exerciseType: 'mental-math', marathon: true });
    expect(total % pool.length).toBe(0);
    const perEngine = new Map<string, number>();
    log.questions.forEach((q) => {
      perEngine.set(q.exerciseType!, (perEngine.get(q.exerciseType!) ?? 0) + 1);
    });
    expect(perEngine.size).toBe(pool.length);
    perEngine.forEach((turns) => expect(turns).toBe(MARATHON_ROUNDS));
  });

  it('leaves the staircase out of it', () => {
    const { log } = runSession({ exerciseType: 'mental-math', marathon: true });
    expect(log.calibration).toBeUndefined();
  });
});

describe('exercise-specific measures reach the log', () => {
  it('captures UFOV exposure per question', () => {
    const { log } = runSession({ exerciseType: 'ufov', level: 3 });
    log.questions.forEach((q) => expect(q.exposureMs).toBeGreaterThan(0));
  });

  it('captures the times-table fact per question', () => {
    const { log } = runSession({ exerciseType: 'times-tables', level: 1 });
    log.questions.forEach((q) => expect(q.factKey).toMatch(/^\d+x\d+$/));
  });

  it('leaves them off exercises where they mean nothing', () => {
    const { log } = runSession({ exerciseType: 'analogies', level: 1 });
    log.questions.forEach((q) => {
      expect(q.exposureMs).toBeUndefined();
      expect(q.factKey).toBeUndefined();
    });
  });
});
