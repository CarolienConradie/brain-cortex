import { buildSessionLog, manualToSessionLog, ManualSessionInput, questionText } from '../sessionLog';
import { getEngine } from '../engines';
import type { QuestionResult, SessionResult } from '../../types';

function mkQ(isCorrect: boolean, points: number, rt: number): QuestionResult {
  return {
    question: { id: 'q', displayText: '6 × 7' },
    exerciseType: 'multiplication',
    userAnswerLabel: isCorrect ? '42' : '40',
    correctAnswerLabel: '42',
    isCorrect,
    responseTimeMs: rt,
    pointsEarned: points,
    parTimeMs: 8000,
    difficulty: 'medium',
  };
}

const result: SessionResult = {
  exerciseType: 'multiplication',
  difficulty: 'easy',
  questions: [mkQ(true, 150, 1200), mkQ(false, 0, 3000)],
  totalScore: 150,
  accuracy: 0.5,
  avgResponseTimeMs: 2100,
  totalDurationMs: 9000,
  xpEarned: 40,
  completedAt: '2026-05-10T08:30:00.000Z',
};

describe('buildSessionLog', () => {
  const log = buildSessionLog(result, 'train', 1_715_000_000_000);

  it('derives domain + interaction from the engine', () => {
    expect(log.domain).toBe('speed'); // multiplication → speed
    expect(log.interaction).toBe('numeric-input');
  });

  it('carries session-level aggregates through', () => {
    expect(log.source).toBe('train');
    expect(log.exerciseType).toBe('multiplication');
    expect(log.startDifficulty).toBe('easy');
    expect(log.accuracy).toBe(0.5);
    expect(log.totalScore).toBe(150);
    expect(log.xpEarned).toBe(40);
    expect(log.questionCount).toBe(2);
    expect(log.correctCount).toBe(1);
    expect(log.completedAt).toBe(result.completedAt);
    expect(log.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('flattens each question with a fresh 0-based index', () => {
    expect(log.questions).toHaveLength(2);
    expect(log.questions.map((q) => q.index)).toEqual([0, 1]);
    expect(log.questions[0]).toMatchObject({
      prompt: '6 × 7',
      correctAnswer: '42',
      userAnswer: '42',
      isCorrect: true,
      responseTimeMs: 1200,
      parTimeMs: 8000,
      difficulty: 'medium',
      pointsEarned: 150,
    });
    expect(log.questions[1].isCorrect).toBe(false);
  });
});

describe('manualToSessionLog', () => {
  const input: ManualSessionInput = {
    source: 'benchmark',
    exerciseType: 'pattern',
    domain: 'reasoning',
    interaction: 'multiple-choice',
    startDifficulty: 'medium',
    startedAtMs: Date.now() - 5000,
    questions: [
      { index: 0, prompt: 'p1', correctAnswer: 'a', userAnswer: 'a', isCorrect: true, responseTimeMs: 1000, parTimeMs: 0, difficulty: 'medium', pointsEarned: 20 },
      { index: 1, prompt: 'p2', correctAnswer: 'b', userAnswer: 'c', isCorrect: false, responseTimeMs: 2000, parTimeMs: 0, difficulty: 'medium', pointsEarned: 0 },
    ],
  };
  const log = manualToSessionLog(input);

  it('computes aggregates from the questions', () => {
    expect(log.accuracy).toBe(0.5);
    expect(log.totalScore).toBe(20);
    expect(log.avgResponseTimeMs).toBe(1500); // mean of positive RTs
    expect(log.correctCount).toBe(1);
    expect(log.questionCount).toBe(2);
    expect(log.xpEarned).toBe(0); // manual sessions don't award XP in the log
    expect(log.source).toBe('benchmark');
    expect(log.domain).toBe('reasoning');
    expect(log.totalDurationMs).toBeGreaterThanOrEqual(4000);
  });

  it('handles an empty question set safely', () => {
    const empty = manualToSessionLog({ ...input, questions: [] });
    expect(empty.accuracy).toBe(0);
    expect(empty.avgResponseTimeMs).toBe(0);
    expect(empty.questionCount).toBe(0);
  });
});

describe('sessionLog: research completeness', () => {
  const q = (over: Partial<QuestionResult> = {}): QuestionResult => ({
    question: { id: 'q', displayText: '2 + 2', payload: {} },
    exerciseType: 'mental-math',
    userAnswerLabel: '4',
    correctAnswerLabel: '4',
    isCorrect: true,
    responseTimeMs: 900,
    pointsEarned: 100,
    parTimeMs: 5_000,
    difficulty: 'easy',
    ...over,
  });

  const session = (over: Partial<SessionResult> = {}): SessionResult => ({
    exerciseType: 'mental-math',
    difficulty: 'easy',
    questions: [q()],
    totalScore: 100,
    accuracy: 1,
    avgResponseTimeMs: 900,
    totalDurationMs: 9_000,
    xpEarned: 20,
    completedAt: new Date().toISOString(),
    ...over,
  });

  it('attributes each question to the engine that produced it', () => {
    // Marathon and Mix rotate engines. Filing every question under the session
    // type mislabelled most of the dataset once the Marathon became the daily
    // default.
    const log = buildSessionLog(
      session({
        questions: [
          q({ exerciseType: 'mental-math' }),
          q({ exerciseType: 'stroop' }),
          q({ exerciseType: 'analogies' }),
        ],
      }),
      'marathon',
      Date.now(),
    );
    expect(log.questions.map((x) => x.exerciseType)).toEqual([
      'mental-math', 'stroop', 'analogies',
    ]);
    expect(log.engines).toEqual(['mental-math', 'stroop', 'analogies']);
  });

  it('carries the level a session was played at', () => {
    // Without it a session can not be placed on the ladder at all.
    const log = buildSessionLog(
      session({ level: 5, isBossRound: true, hintsUsed: 0 }),
      'train',
      Date.now(),
    );
    expect(log).toMatchObject({ level: 5, isBossRound: true, hintsUsed: 0 });
  });

  it('records where the pitch ended up, so two "level 5" sessions are comparable', () => {
    const pitches = [{ exerciseType: 'mental-math' as const, level: 5, intensity: 0.82, questionsAnswered: 10 }];
    expect(buildSessionLog(session({ level: 5 }), 'train', Date.now(), pitches).pitches).toEqual(pitches);
  });

  it('captures the UFOV exposure: the measure that paradigm exists to produce', () => {
    const log = buildSessionLog(
      session({
        exerciseType: 'ufov',
        questions: [q({
          exerciseType: 'ufov',
          question: { id: 'u', displayText: '', payload: { exposureMs: 220 } },
        })],
      }),
      'train',
      Date.now(),
    );
    expect(log.questions[0].exposureMs).toBe(220);
  });

  it('captures the times-table fact so cells can be analysed individually', () => {
    const log = buildSessionLog(
      session({
        questions: [q({
          exerciseType: 'times-tables',
          question: { id: 't', displayText: '7 × 8', payload: { factKey: '7x8' } },
        })],
      }),
      'train',
      Date.now(),
    );
    expect(log.questions[0].factKey).toBe('7x8');
  });

  it('leaves exercise-specific measures out where they mean nothing', () => {
    // An exposure time on an analogies question would be noise in the dataset.
    const log = buildSessionLog(session(), 'train', Date.now());
    expect(log.questions[0].exposureMs).toBeUndefined();
    expect(log.questions[0].factKey).toBeUndefined();
  });
});

describe('questionText', () => {
  it('tells one times-table fact from another', () => {
    // Every one of them used to be logged as "What is".
    const texts = Array.from({ length: 60 }, () =>
      questionText(getEngine('times-tables').generateOne('hard')));
    expect(new Set(texts).size).toBeGreaterThan(5);
    texts.forEach((t) => expect(t).toMatch(/\d+ × \d+/));
  });

  it('keeps the instruction, which decides the answer in Stroop', () => {
    const ask = (prompt: string) => questionText({ id: 'q', prompt, displayText: 'RED' });
    expect(ask('What COLOR is the text?')).not.toBe(ask('Which WORD is shown?'));
  });

  it('is just the instruction for a purely visual question', () => {
    expect(questionText({ id: 'q', prompt: 'What was in the middle?', displayText: '' }))
      .toBe('What was in the middle?');
  });
});
