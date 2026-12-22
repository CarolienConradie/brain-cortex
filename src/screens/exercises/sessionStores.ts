import type { AssignedSlot, ExerciseSource, ExerciseType, SessionResult, SessionSpec } from '../../types';
import { track } from '../../services/analytics';
import { useCalibrationStore } from '../../store/calibrationStore';
import { useEventLogStore } from '../../store/eventLogStore';
import { useFactMasteryStore } from '../../store/factMasteryStore';
import { useMistakeStore } from '../../store/mistakeStore';
import { useProgressStore } from '../../store/progressStore';
import { useWorkoutStore } from '../../store/workoutStore';
import { recordOutcome } from '../../utils/engines/recentItems';
import { todayStr } from '../../utils/dates';
import { AnsweredQuestion, Session, createSession } from './session';

/**
 * Where a session meets the player's saved data and analytics. The session
 * says what happened; this is the only place that writes it down.
 */

const SOURCE: Record<SessionSpec['kind'], ExerciseSource> = {
  level: 'train',
  mix: 'workout',
  marathon: 'marathon',
};

/** A session pitched for this player, today. */
export function openSession(spec: SessionSpec): Session {
  const { exerciseLevels } = useProgressStore.getState();
  const levels = Object.fromEntries(
    Object.entries(exerciseLevels).map(([type, state]) => [type, state?.currentLevel]),
  ) as Partial<Record<ExerciseType, number>>;
  return createSession({
    spec,
    levels,
    pitchOf: useCalibrationStore.getState().get,
    date: todayStr(),
  });
}

export function recordStart({ spec, engine, difficulty, level, isBossRound }: Session): void {
  track({
    type: 'session_start',
    exerciseType: engine.meta.type,
    domain: engine.meta.domain,
    difficulty,
    level,
    isBoss: isBossRound,
    source: SOURCE[spec.kind],
  });
}

/**
 * Save one answer. This happens as the session is played, so what the player
 * got wrong is kept even if they leave before the end.
 */
export function recordAnswer({ asked, result, factAttempt, reviewOutcome, mistake }: AnsweredQuestion): void {
  if (factAttempt) {
    const { key, correct, responseMs } = factAttempt;
    useFactMasteryStore.getState().recordAttempt(key, correct, responseMs);
  }
  if (reviewOutcome) {
    const { bucket, key, correct } = reviewOutcome;
    recordOutcome(bucket, key, correct);
  }
  if (mistake) useMistakeStore.getState().recordMistake(mistake);
  track({
    type: 'question_answered',
    exerciseType: result.exerciseType,
    level: asked.level,
    correct: result.isCorrect,
    responseMs: result.responseTimeMs,
    questionIndex: asked.index,
  });
}

/** Save a finished session. Returns the result to show, with the XP it earned. */
export function recordFinish(
  session: Session,
  { startedAtMs, assigned }: { startedAtMs: number; assigned?: AssignedSlot },
): SessionResult {
  const { result, pitches } = session.finish({ startedAtMs, finishedAtMs: Date.now() });
  pitches.forEach(({ exerciseType, level, intensity, questionsAnswered }) => {
    useCalibrationStore.getState().record(exerciseType, level, { intensity, questionsAnswered });
  });
  // What the player is shown is what they were given: the streak bonus is
  // added on recording.
  const shown = { ...result, xpEarned: useProgressStore.getState().recordExercise(result) };
  useEventLogStore.getState().logSession(result, SOURCE[session.spec.kind], startedAtMs, pitches);
  if (assigned) {
    useWorkoutStore.getState().markExerciseComplete(assigned.date, assigned.exerciseId, shown);
  }
  if (session.spec.kind === 'marathon') useProgressStore.getState().markMarathonDone();
  return shown;
}

/** The player left before the last answer. The rest of the session is dropped. */
export function recordAbandon({ engine, level, results }: Session): void {
  track({
    type: 'session_abandon',
    exerciseType: engine.meta.type,
    level,
    questionIndex: results.length,
    reason: 'nav_back',
  });
}
