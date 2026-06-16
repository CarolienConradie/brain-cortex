import { buildSessionLog, manualToSessionLog, ManualSessionInput } from '../sessionLog';
import type { QuestionResult, SessionResult } from '../../types';

function mkQ(isCorrect: boolean, points: number, rt: number): QuestionResult {
  return {
    question: { id: 'q', displayText: '6 × 7' },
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
      prompt: '6 × 7', // falls back to displayText when no prompt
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
