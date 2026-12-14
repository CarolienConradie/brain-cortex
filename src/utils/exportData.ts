import { SessionLog } from '../store/eventLogStore';

/** Full nested dataset as pretty JSON (one object per session, with questions). */
export function toSessionsJson(sessions: SessionLog[]): string {
  return JSON.stringify(sessions, null, 2);
}

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  // Quote if it contains comma, quote, or newline; double internal quotes.
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const QUESTION_COLUMNS = [
  'session_id',
  'started_at',
  'completed_at',
  'date',
  'hour_of_day',
  'day_of_week',
  'source',
  'exercise_type',
  'domain',
  'interaction',
  'start_difficulty',
  'session_accuracy',
  'session_score',
  'q_index',
  'q_difficulty',
  'prompt',
  'correct_answer',
  'user_answer',
  'is_correct',
  'response_time_ms',
  'par_time_ms',
  'points_earned',
] as const;

/**
 * Flattened, pandas-friendly CSV, one row per question, carrying its session's
 * context. `pd.read_csv(...)` gives you a tidy dataframe you can aggregate.
 */
export function toQuestionsCsv(sessions: SessionLog[]): string {
  const rows: string[] = [QUESTION_COLUMNS.join(',')];
  for (const s of sessions) {
    for (const q of s.questions) {
      rows.push(
        [
          s.id,
          s.startedAt,
          s.completedAt,
          s.date,
          s.hourOfDay,
          s.dayOfWeek,
          s.source,
          s.exerciseType,
          s.domain,
          s.interaction,
          s.startDifficulty,
          s.accuracy,
          s.totalScore,
          q.index,
          q.difficulty,
          q.prompt,
          q.correctAnswer,
          q.userAnswer,
          q.isCorrect ? 1 : 0,
          q.responseTimeMs,
          q.parTimeMs,
          q.pointsEarned,
        ].map(csvCell).join(',')
      );
    }
  }
  return rows.join('\n');
}

/** Short human summary for the export sheet / confirmation. */
export function exportSummary(sessions: SessionLog[]): string {
  if (sessions.length === 0) return 'No sessions recorded yet';
  const questions = sessions.reduce((n, s) => n + s.questions.length, 0);
  const firstDate = sessions[0].date;
  const lastDate = sessions[sessions.length - 1].date;
  return `${sessions.length} sessions · ${questions} questions · ${firstDate} → ${lastDate}`;
}
