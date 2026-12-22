import { openSession, recordAbandon, recordAnswer, recordFinish, recordStart } from '../sessionStores';
import { assignedLaunch } from '../launchParams';
import { play, PlayOptions } from './playSession';
import { initAnalytics, resetAnalytics } from '../../../services/analytics';
import type { AnalyticsEvent } from '../../../services/analytics/events';
import { clearPlayerData } from '../../../store/playerData';
import { useCalibrationStore } from '../../../store/calibrationStore';
import { useEventLogStore } from '../../../store/eventLogStore';
import { useFactMasteryStore } from '../../../store/factMasteryStore';
import { useMistakeStore } from '../../../store/mistakeStore';
import { useProgressStore } from '../../../store/progressStore';
import { useWorkoutStore } from '../../../store/workoutStore';
import { daysAgoStr, todayStr } from '../../../utils/dates';
import { outcomeFor } from '../../../utils/engines/recentItems';
import type { SessionSpec } from '../../../types';

jest.mock('../../../services/sync', () => ({ logSessionToCloud: jest.fn(async () => {}) }));

/** The real stores, played the way the game screen plays them. */

let events: AnalyticsEvent[] = [];
const eventsOf = (type: AnalyticsEvent['type']) => events.filter((e) => e.type === type);
const progress = () => useProgressStore.getState();

const playThrough = (spec: SessionSpec, options: PlayOptions = {}) => {
  const session = openSession(spec);
  play(session, { onAnswer: recordAnswer, ...options });
  return recordFinish(session, { startedAtMs: Date.now() - 60_000 });
};

beforeEach(() => {
  clearPlayerData();
  events = [];
  initAnalytics({ track: (e) => events.push(e) } as Parameters<typeof initAnalytics>[0]);
});
afterEach(() => resetAnalytics());

const MIX = { kind: 'mix', exerciseType: 'mental-math', level: 1 } as const;
const level = (n: number) => ({ highestUnlocked: n, currentLevel: n });

describe('openSession', () => {
  it('asks at the levels and pitch the player has reached', () => {
    useProgressStore.setState({ exerciseLevels: { 'times-tables': level(5) } });
    useCalibrationStore.getState().record('times-tables', 5, { intensity: 0.8, questionsAnswered: 60 });
    const session = openSession(MIX);
    const [, sibling] = play(session);
    expect(sibling.asked.level).toBe(5);
    const { pitches } = session.finish({ startedAtMs: 0, finishedAtMs: 1 });
    expect(pitches[1].intensity).toBeGreaterThan(0.8);
  });
});

describe('recordAnswer', () => {
  it('files a times-table answer under its fact', () => {
    const [first] = play(openSession({ kind: 'level', exerciseType: 'times-tables', level: 1 }), {
      stopAfter: 1, onAnswer: recordAnswer,
    });
    const { key } = first.factAttempt!;
    expect(useFactMasteryStore.getState().stats[key]).toBeDefined();
  });

  it('schedules a missed bank item for review and lists the mistake', () => {
    const [first] = play(openSession({ kind: 'level', exerciseType: 'analogies', level: 1 }), {
      stopAfter: 1, right: () => false, onAnswer: recordAnswer,
    });
    const { bucket, key } = first.reviewOutcome!;
    expect(outcomeFor(bucket, key)).toBeDefined();
    expect(useMistakeStore.getState().mistakes).toHaveLength(1);
  });

  it('reports each question with its own exercise and level', () => {
    useProgressStore.setState({ exerciseLevels: { 'times-tables': level(5) } });
    play(openSession(MIX), { stopAfter: 2, onAnswer: recordAnswer });
    expect(eventsOf('question_answered')).toMatchObject([
      { exerciseType: 'mental-math', level: 1, questionIndex: 0 },
      { exerciseType: 'times-tables', level: 5, questionIndex: 1 },
    ]);
  });
});

describe('recordFinish', () => {
  it('shows the XP it awarded, streak bonus included', () => {
    useProgressStore.setState({ streak: 6, lastActiveDate: daysAgoStr(1) });
    const shown = playThrough({ kind: 'level', exerciseType: 'pattern', level: 1 });
    expect(progress().xp).toBe(shown.xpEarned);
    expect(useEventLogStore.getState().sessions[0].xpEarned).toBeLessThan(shown.xpEarned);
  });

  it('remembers each exercise\'s pitch, and logs it', () => {
    playThrough({ kind: 'marathon' });
    const [log] = useEventLogStore.getState().sessions;
    expect(log.source).toBe('marathon');
    expect(log.pitches).toHaveLength(5);
    log.pitches!.forEach(({ exerciseType, level: at, intensity, questionsAnswered }) => {
      expect(useCalibrationStore.getState().get(exerciseType, at))
        .toEqual({ intensity, trials: questionsAnswered, sessions: 1 });
    });
  });

  it('marks the day\'s Marathon as done, and only for a Marathon', () => {
    playThrough(MIX);
    expect(progress().lastMarathonDate).not.toBe(todayStr());
    playThrough({ kind: 'marathon' });
    expect(progress().lastMarathonDate).toBe(todayStr());
  });

  it('completes the slot in the day\'s plan it was started from', () => {
    const plan = useWorkoutStore.getState().getTodaysWorkout({
      count: 5, domains: progress().domains, baselineScores: {}, recentDomains: [], exerciseLevels: {},
    } as Parameters<ReturnType<typeof useWorkoutStore.getState>['getTodaysWorkout']>[0]);
    const { session: spec, assigned } = assignedLaunch(plan.exercises[1], plan.date);
    const session = openSession(spec);
    play(session);
    const shown = recordFinish(session, { startedAtMs: Date.now(), assigned });
    const after = useWorkoutStore.getState().workouts[plan.date].exercises;
    expect(after.map((e) => e.completed)).toEqual([false, true, false, false, false]);
    expect(after[1].result).toEqual(shown);
  });

  it('opens the next level on a Mix\'s own questions, whatever happens in the others', () => {
    // Mental Math level 1 opens after two sessions at 80%. Its own questions
    // were perfect; the Times Tables ones in between were all missed.
    const right: PlayOptions['right'] = ({ engine }) => engine.meta.type === 'mental-math';
    playThrough(MIX, { right });
    playThrough(MIX, { right });
    expect(progress().exerciseLevels['mental-math']!.highestUnlocked).toBe(2);
  });

  it('does not open it on the strength of the others either', () => {
    useProgressStore.setState({ exerciseLevels: { 'mental-math': level(2) } });
    const right: PlayOptions['right'] = ({ engine, index }) =>
      engine.meta.type !== 'mental-math' || index > 0;
    // 6 of 7 right each time, which clears level 2's 85%. 3 of its own 4 don't.
    for (let i = 0; i < 4; i++) playThrough({ ...MIX, level: 2 }, { right });
    expect(progress().sessionHistory.at(-1)!.accuracy).toBeGreaterThan(0.85);
    expect(progress().exerciseLevels['mental-math']!.highestUnlocked).toBe(2);
  });
});

describe('leaving part way', () => {
  it('reports where, keeps the mistakes and drops the rest', () => {
    const session = openSession({ kind: 'level', exerciseType: 'times-tables', level: 1 });
    recordStart(session);
    play(session, { stopAfter: 3, right: () => false, onAnswer: recordAnswer });
    recordAbandon(session);

    expect(eventsOf('session_start')).toMatchObject([{ exerciseType: 'times-tables', level: 1, source: 'train' }]);
    expect(eventsOf('session_abandon')).toMatchObject([
      { exerciseType: 'times-tables', level: 1, questionIndex: 3, reason: 'nav_back' },
    ]);
    expect(useMistakeStore.getState().mistakes.length).toBeGreaterThan(0);
    expect(progress()).toMatchObject({ xp: 0, streak: 0, sessionHistory: [] });
    expect(useCalibrationStore.getState().byLevel).toEqual({});
    expect(useEventLogStore.getState().sessions).toEqual([]);
  });
});
