import { resolveAnswer, AnswerInput } from '../answerPipeline';
import { getEngine } from '../../../utils/engines';
import { TARGET_ACCURACY, DEFAULT_INTENSITY } from '../../../utils/adaptiveDifficulty';
import type { ExerciseQuestion } from '../../../types';

const engine = getEngine('mental-math');

const q = (payload: Record<string, unknown> = {}): ExerciseQuestion => ({
  id: 'q1',
  displayText: '2 + 2',
  payload: { answer: 4, ...payload },
});

const base = (over: Partial<AnswerInput> = {}): AnswerInput => ({
  engine,
  question: q(),
  rawAnswer: '4',
  responseTimeMs: 1_200,
  parTimeMs: 6_000,
  difficulty: 'medium',
  streak: 0,
  useVector: true,
  marathon: false,
  intensity: DEFAULT_INTENSITY,
  trials: 50,
  recent: [],
  ...over,
});

describe('resolveAnswer — scoring and streaks', () => {
  it('marks a right answer correct and grows the streak', () => {
    const out = resolveAnswer(base({ streak: 2 }));
    expect(out.isCorrect).toBe(true);
    expect(out.streak).toBe(3);
    expect(out.result.pointsEarned).toBeGreaterThan(0);
  });

  it('resets the streak on a miss', () => {
    expect(resolveAnswer(base({ rawAnswer: '5', streak: 4 })).streak).toBe(0);
  });

  it('treats a skipped question as wrong but not as an answer', () => {
    const out = resolveAnswer(base({ rawAnswer: null }));
    expect(out.isCorrect).toBe(false);
    expect(out.result.userAnswerLabel).toBeNull();
    // Skipping is not evidence about anything, so nothing is recorded against
    // it — but it still counts against the session's accuracy.
    expect(out.mistake).toBeUndefined();
    expect(out.factAttempt).toBeUndefined();
    expect(out.reviewOutcome).toBeUndefined();
  });

  it('attributes the question to the engine that produced it', () => {
    // Marathon rotates engines; the session's own type would mislabel these.
    const out = resolveAnswer(base({ engine: getEngine('stroop'), rawAnswer: null }));
    expect(out.result.exerciseType).toBe('stroop');
  });
});

describe('resolveAnswer — what gets recorded', () => {
  it('records a fact attempt only for questions drawn from a fact', () => {
    expect(resolveAnswer(base()).factAttempt).toBeUndefined();
    const out = resolveAnswer(base({ question: q({ factKey: '7x8' }), responseTimeMs: 900 }));
    expect(out.factAttempt).toEqual({ key: '7x8', correct: true, responseMs: 900 });
  });

  it('records a review outcome only for questions drawn from a bank item', () => {
    expect(resolveAnswer(base()).reviewOutcome).toBeUndefined();
    const out = resolveAnswer(base({
      question: q({ reviewBucket: 'spelling:easy', reviewKey: 'receive' }),
      rawAnswer: '5',
    }));
    expect(out.reviewOutcome).toEqual({
      bucket: 'spelling:easy', key: 'receive', correct: false,
    });
  });

  it('carries the review key onto the mistake, so a later review can schedule it', () => {
    const out = resolveAnswer(base({
      question: q({ reviewBucket: 'analogies:medium', reviewKey: 'a|c' }),
      rawAnswer: '5',
    }));
    expect(out.mistake).toMatchObject({
      reviewBucket: 'analogies:medium',
      reviewKey: 'a|c',
      userAnswer: '5',
    });
  });

  it('records no mistake when the answer was right', () => {
    expect(resolveAnswer(base()).mistake).toBeUndefined();
  });
});

describe('resolveAnswer — difficulty adaptation', () => {
  it('steps the staircase on a level-driven session', () => {
    const up = resolveAnswer(base({ intensity: 0.5 }));
    const down = resolveAnswer(base({ intensity: 0.5, rawAnswer: '5' }));
    expect(up.nextIntensity!).toBeGreaterThan(0.5);
    expect(down.nextIntensity!).toBeLessThan(0.5);
    // The ratio between the two steps is what converges on 85%.
    const rise = up.nextIntensity! - 0.5;
    const fall = 0.5 - down.nextIntensity!;
    expect(fall / rise).toBeCloseTo(TARGET_ACCURACY / (1 - TARGET_ACCURACY), 5);
  });

  it('leaves the staircase alone in Marathon mode', () => {
    // Marathon holds each engine at its own level, so there is no single
    // scale to move along.
    const out = resolveAnswer(base({ marathon: true }));
    expect(out.nextIntensity).toBeUndefined();
    expect(out.nextTrials).toBeUndefined();
  });

  it('does not step the staircase on a skipped question', () => {
    expect(resolveAnswer(base({ rawAnswer: null })).nextIntensity).toBeUndefined();
  });

  it('runs the legacy CAT only for sessions with no level', () => {
    expect(resolveAnswer(base()).nextDifficulty).toBeUndefined();
    const legacy = resolveAnswer(base({ useVector: false }));
    expect(legacy.nextDifficulty).toBeDefined();
  });

  it('clears the CAT window when the difficulty actually steps', () => {
    // Three in a row promotes; the window resets so it cannot fire again
    // on the very next answer.
    const out = resolveAnswer(base({ useVector: false, difficulty: 'easy', recent: [true, true] }));
    expect(out.nextDifficulty).toBe('medium');
    expect(out.nextRecent).toEqual([]);
  });

  it('keeps the CAT window growing while the difficulty holds', () => {
    const out = resolveAnswer(base({ useVector: false, difficulty: 'easy', recent: [true] }));
    expect(out.nextDifficulty).toBe('easy');
    expect(out.nextRecent).toEqual([true, true]);
  });
});
