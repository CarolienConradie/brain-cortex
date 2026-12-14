import { toQuestionsCsv, toSessionsJson, exportSummary } from '../exportData';
import type { SessionLog, QuestionLog } from '../sessionLog';

function mkQuestion(over: Partial<QuestionLog> = {}): QuestionLog {
  return {
    index: 0,
    prompt: 'What comes next?',
    correctAnswer: '6',
    userAnswer: '6',
    isCorrect: true,
    responseTimeMs: 1200,
    parTimeMs: 8000,
    difficulty: 'medium',
    pointsEarned: 150,
    ...over,
  };
}

function mkSession(id: string, date: string, questions: QuestionLog[]): SessionLog {
  return {
    id,
    startedAt: `${date}T08:00:00.000Z`,
    completedAt: `${date}T08:03:00.000Z`,
    date,
    hourOfDay: 8,
    dayOfWeek: 1,
    source: 'train',
    exerciseType: 'multiplication',
    domain: 'speed',
    interaction: 'numeric-input',
    startDifficulty: 'easy',
    accuracy: questions.filter((q) => q.isCorrect).length / (questions.length || 1),
    totalScore: questions.reduce((s, q) => s + q.pointsEarned, 0),
    xpEarned: 40,
    avgResponseTimeMs: 1200,
    totalDurationMs: 180000,
    questionCount: questions.length,
    correctCount: questions.filter((q) => q.isCorrect).length,
    questions,
  };
}

describe('toQuestionsCsv', () => {
  const sessions = [
    mkSession('s1', '2026-05-01', [mkQuestion(), mkQuestion({ index: 1, isCorrect: false })]),
    mkSession('s2', '2026-05-02', [mkQuestion({ index: 0 })]),
  ];

  it('emits a header plus one row per question', () => {
    const lines = toQuestionsCsv(sessions).split('\n');
    expect(lines).toHaveLength(1 + 3); // header + 3 questions
    expect(lines[0].startsWith('session_id,started_at,completed_at')).toBe(true);
    expect(lines[0]).toContain('par_time_ms');
  });

  it('writes is_correct as 1/0', () => {
    const rows = toQuestionsCsv(sessions).split('\n').slice(1);
    const cols = (row: string) => row.split(',');
    const isCorrectIdx = toQuestionsCsv(sessions).split('\n')[0].split(',').indexOf('is_correct');
    expect(cols(rows[0])[isCorrectIdx]).toBe('1');
    expect(cols(rows[1])[isCorrectIdx]).toBe('0');
  });

  it('escapes cells containing commas/quotes', () => {
    const tricky = [mkSession('s3', '2026-05-03', [mkQuestion({ prompt: '2, 4, 6, ?' })])];
    const csv = toQuestionsCsv(tricky);
    expect(csv).toContain('"2, 4, 6, ?"'); // comma-bearing cell is quoted
  });
});

describe('toSessionsJson', () => {
  it('round-trips through JSON', () => {
    const sessions = [mkSession('s1', '2026-05-01', [mkQuestion()])];
    const parsed = JSON.parse(toSessionsJson(sessions));
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe('s1');
    expect(parsed[0].questions[0].correctAnswer).toBe('6');
  });
});

describe('exportSummary', () => {
  it('summarises counts and the date range', () => {
    const sessions = [
      mkSession('s1', '2026-05-01', [mkQuestion(), mkQuestion()]),
      mkSession('s2', '2026-05-04', [mkQuestion()]),
    ];
    expect(exportSummary(sessions)).toBe('2 sessions · 3 questions · 2026-05-01 → 2026-05-04');
  });

  it('says so plainly when there is nothing to export', () => {
    expect(exportSummary([])).toBe('No sessions recorded yet');
  });
});
