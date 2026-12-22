import { getXpToday, useProgressStore } from '../progressStore';
import { setFactStatsProvider, resetFactStatsProvider, applyAttempt, allFacts } from '../../utils/factMastery';
import type { FactStats } from '../../utils/factMastery';
import { findRustySkills } from '../../utils/rustySkills';
import { daysAgoStr, todayStr } from '../../utils/dates';
import type { ExerciseType, QuestionResult, SessionResult } from '../../types';

/**
 * `recordExercise` is the app's single write path: XP with its streak
 * multiplier, app levels, per-domain scores, the brain score, session history,
 * level unlocks, per-level bests and achievements all move in one reducer.
 *
 * Its extracted helpers were tested; the reducer that wires them together was
 * not, and it's the place where a mistake costs a player real progress.
 */


const question = (isCorrect = true): QuestionResult => ({
  question: { id: 'q', displayText: '2 + 2' },
  exerciseType: 'mental-math',
  userAnswerLabel: '4',
  correctAnswerLabel: '4',
  isCorrect,
  responseTimeMs: 1_200,
  pointsEarned: 100,
  parTimeMs: 6_000,
  difficulty: 'medium',
});

const session = (over: Partial<SessionResult> = {}): SessionResult => ({
  exerciseType: 'mental-math',
  difficulty: 'medium',
  questions: [question(), question()],
  totalScore: 200,
  accuracy: 1,
  avgResponseTimeMs: 1_200,
  totalDurationMs: 12_000,
  xpEarned: 50,
  completedAt: new Date().toISOString(),
  ...over,
});

const record = (over?: Partial<SessionResult>) =>
  useProgressStore.getState().recordExercise(session(over));

const state = () => useProgressStore.getState();

beforeEach(() => {
  useProgressStore.getState().reset();
  resetFactStatsProvider();
});

describe('recordExercise: counters', () => {
  it('counts the session and awards XP', () => {
    record();
    expect(state().totalExercisesCompleted).toBe(1);
    expect(state().xp).toBeGreaterThanOrEqual(50);
  });

  it('keeps the best accuracy rather than the latest', () => {
    record({ accuracy: 0.9 });
    record({ accuracy: 0.4 });
    expect(state().bestAccuracy).toBe(0.9);
  });

  it('keeps the fastest response time rather than the latest', () => {
    record({ avgResponseTimeMs: 3_000 });
    record({ avgResponseTimeMs: 5_000 });
    expect(state().fastestAvgResponseTimeMs).toBe(3_000);
  });

  it('takes the first session as the fastest, not zero', () => {
    // Starting from 0 and taking a min would pin this at 0 forever.
    record({ avgResponseTimeMs: 4_000 });
    expect(state().fastestAvgResponseTimeMs).toBe(4_000);
  });

  it('accumulates today\'s XP across sessions', () => {
    record();
    const afterOne = state().xpEarnedToday;
    record();
    expect(state().xpEarnedToday).toBeGreaterThan(afterOne);
    expect(state().xpEarnedTodayDate).toBe(todayStr());
  });

  it('starts today\'s XP fresh when the stored day is stale', () => {
    record();
    useProgressStore.setState({ xpEarnedTodayDate: '2020-01-01', xpEarnedToday: 9_999 });
    record();
    expect(state().xpEarnedToday).toBeLessThan(9_999);
  });

  it('shows no XP today until some is earned today', () => {
    // The stored total outlives its day: it read "809 XP Today" weeks later.
    useProgressStore.setState({ xpEarnedTodayDate: daysAgoStr(1), xpEarnedToday: 809 });
    expect(getXpToday(state(), todayStr())).toBe(0);
    record();
    expect(getXpToday(state(), todayStr())).toBe(state().xpEarnedToday);
    expect(state().xpEarnedToday).toBeGreaterThan(0);
  });
});

describe('recordExercise: a Marathon', () => {
  const ANCHORS: ExerciseType[] = [
    'mental-math', 'memory-sequence', 'stroop', 'pattern', 'analogies',
  ];
  /** Four questions per domain, filed under Mental Math as the app does. */
  const marathon = (missed: ExerciseType[] = []) => {
    const questions = Array.from({ length: 4 }, () => ANCHORS).flat()
      .map((exerciseType) => ({ ...question(!missed.includes(exerciseType)), exerciseType }));
    const accuracy = questions.filter((q) => q.isCorrect).length / questions.length;
    record({ exerciseType: 'mental-math', questions, accuracy });
  };

  it('credits each domain with how its own questions went', () => {
    // The whole session used to go to Speed and the other four never moved.
    marathon(['stroop']);
    const { domains } = state();
    Object.values(domains).forEach((d) => expect(d.sessions).toBe(1));
    expect(domains.attention.score).toBeLessThan(domains.memory.score);
    expect(domains.speed.score).toBe(domains.memory.score);
  });

  it('never unlocks a level, however many are played', () => {
    // Four questions isn't a session at any level, least of all for an
    // exercise the Marathon may not have asked that day.
    for (let i = 0; i < 10; i++) marathon();
    expect(state().pendingExerciseUnlocks).toEqual([]);
    expect(state().exerciseLevels['mental-math']?.highestUnlocked ?? 1).toBe(1);
  });

  it('leaves each domain\'s recommended difficulty alone', () => {
    const before = Object.values(state().domains).map((d) => d.adaptiveDifficulty);
    for (let i = 0; i < 10; i++) marathon();
    expect(Object.values(state().domains).map((d) => d.adaptiveDifficulty)).toEqual(before);
  });

  it('counts as practice for every exercise it asked', () => {
    const level = { highestUnlocked: 3, currentLevel: 3 };
    useProgressStore.setState({
      exerciseLevels: { 'mental-math': level, stroop: level },
    });
    record({ exerciseType: 'stroop' });
    useProgressStore.setState((s) => ({
      sessionHistory: s.sessionHistory.map((r) => ({ ...r, date: daysAgoStr(30) })),
    }));
    const rusty = () =>
      findRustySkills(state().sessionHistory, state().exerciseLevels, todayStr()).map((r) => r.exerciseType);
    expect(rusty()).toContain('stroop');
    marathon();
    expect(rusty()).not.toContain('stroop');
  });
});

describe('recordExercise: a Mix', () => {
  /** Mental Math and Times Tables in turn, one of them all wrong. */
  const mix = (missed: ExerciseType) => {
    const types: ExerciseType[] = ['mental-math', 'times-tables', 'mental-math', 'times-tables'];
    const questions = types.map((exerciseType) => ({
      ...question(exerciseType !== missed), exerciseType, hintUsed: exerciseType === 'times-tables',
    }));
    record({ exerciseType: 'mental-math', level: 1, questions, accuracy: 0.5, hintsUsed: 2 });
  };

  it('keeps apart how the launched exercise went', () => {
    mix('times-tables');
    expect(state().sessionHistory.at(-1)).toMatchObject({
      accuracy: 0.5, hintsUsed: 2, ownShare: { accuracy: 1, hintsUsed: 0 },
    });
  });

  it('counts once for its domain, as a whole', () => {
    mix('times-tables');
    const { score, sessions } = state().domains.speed;
    expect(sessions).toBe(1);
    useProgressStore.getState().reset();
    record({ accuracy: 0.5 });
    expect(state().domains.speed.score).toBe(score);
  });

  it('sets no best for the level: only some of the score was earned there', () => {
    mix('times-tables');
    expect(state().bestPerLevel['mental-math']).toBeUndefined();
    expect(state().pendingBestDelta).toBeNull();
    record({ level: 1 });
    expect(state().bestPerLevel['mental-math']![1].bestScore).toBe(200);
  });
});

describe('recordExercise: missed days', () => {
  const lapsed = (over: object) =>
    useProgressStore.setState({ streak: 12, lastActiveDate: daysAgoStr(3), ...over });

  it('spends a banked shield before counting today', () => {
    // A phone can hold the app suspended for days and hand it back mid-screen,
    // so Home never remounts and the shield was never spent.
    lapsed({ recoveryShields: 1 });
    record();
    expect(state().streak).toBe(13);
    expect(state().recoveryShields).toBe(0);
  });

  it('starts over when there is no shield to spend', () => {
    lapsed({ recoveryShields: 0 });
    record();
    expect(state().streak).toBe(1);
  });

  it('does not count noticing a lapse as progress', () => {
    // `updatedAt` decides which device's copy wins.
    lapsed({ recoveryShields: 0, updatedAt: 1_000 });
    state().checkAndUpdateStreak();
    expect(state().streak).toBe(0);
    expect(state().updatedAt).toBe(1_000);
  });
});

describe('recordExercise: session history', () => {
  it('appends a record carrying the level and boss flag', () => {
    record({ level: 4, isBossRound: true, hintsUsed: 2 });
    const last = state().sessionHistory.at(-1)!;
    expect(last).toMatchObject({
      exerciseType: 'mental-math',
      domain: 'speed',
      level: 4,
      isBossRound: true,
      hintsUsed: 2,
      date: todayStr(),
    });
  });

  it('reports the XP it actually awarded', () => {
    // Results showed the amount before the streak bonus: +369 on a session
    // that had just added 590.
    useProgressStore.setState({ streak: 6, lastActiveDate: daysAgoStr(1) });
    const awarded = record({ xpEarned: 100 });
    expect(awarded).toBe(160);
    expect(state().xp).toBe(awarded);
  });

  it('stores the bonused XP, not the raw amount', () => {
    // The history feeds the XP charts, so it has to agree with the total.
    useProgressStore.setState({ streak: 10 });
    record({ xpEarned: 50 });
    const gained = state().sessionHistory.at(-1)!.xpEarned;
    expect(gained).toBe(state().xp);
    expect(gained).toBeGreaterThan(50);
  });

  it('caps history so it cannot grow without bound', () => {
    for (let i = 0; i < 205; i++) record();
    expect(state().sessionHistory).toHaveLength(200);
  });
});

describe('recordExercise: domains', () => {
  it('files the session under the domain its exercise trains', () => {
    record({ exerciseType: 'stroop' });
    expect(state().domains.attention.sessions).toBe(1);
    expect(state().domains.speed.sessions).toBe(0);
  });

  it('moves the domain score toward the session rather than replacing it', () => {
    // A weighted average, so one bad session cannot wipe out weeks of work.
    const before = state().domains.speed.score;
    record({ accuracy: 1 });
    const after = state().domains.speed.score;
    expect(after).toBeGreaterThan(before);
    expect(after).toBeLessThan(100);
  });

  it('never lets a domain score exceed 100', () => {
    for (let i = 0; i < 30; i++) record({ accuracy: 1 });
    expect(state().domains.speed.score).toBeLessThanOrEqual(100);
  });

  it('tracks the domain best accuracy independently of the global one', () => {
    record({ exerciseType: 'stroop', accuracy: 0.8 });
    record({ exerciseType: 'mental-math', accuracy: 0.95 });
    expect(state().domains.attention.bestAccuracy).toBe(0.8);
    expect(state().domains.speed.bestAccuracy).toBe(0.95);
  });
});

describe('recordExercise: streaks', () => {
  it('starts a streak on the first session', () => {
    record();
    expect(state().streak).toBeGreaterThanOrEqual(1);
    expect(state().lastActiveDate).toBe(todayStr());
  });

  it('does not double-count two sessions on the same day', () => {
    record();
    const afterOne = state().streak;
    record();
    expect(state().streak).toBe(afterOne);
  });
});

describe('recordExercise: level unlocks', () => {
  it('advances the exercise level once the bar is cleared', () => {
    // Pattern L1 needs 2 sessions at 80%+.
    record({ exerciseType: 'pattern', level: 1, accuracy: 1 });
    record({ exerciseType: 'pattern', level: 1, accuracy: 1 });
    expect(state().exerciseLevels.pattern!.highestUnlocked).toBeGreaterThan(1);
  });

  it('never walks a level back after a bad session', () => {
    // highestUnlocked is a ratchet, a bad day must not lock you out.
    record({ exerciseType: 'pattern', level: 1, accuracy: 1 });
    record({ exerciseType: 'pattern', level: 1, accuracy: 1 });
    const peak = state().exerciseLevels.pattern!.highestUnlocked;
    record({ exerciseType: 'pattern', level: 1, accuracy: 0 });
    expect(state().exerciseLevels.pattern!.highestUnlocked).toBe(peak);
  });

  it('holds the Times Tables boss shut until the grid is actually known', () => {
    // The gate sits on level 6, so it guards entry to "Boss: Instant Recall".
    // Sessions and accuracy alone must not open it, a boss named for recall
    // should require actual recall. This is the path that grants the unlock,
    // so a criterion missed here would be cosmetic.
    useProgressStore.setState({
      exerciseLevels: { 'times-tables': { highestUnlocked: 6, currentLevel: 6 } },
    });
    for (let i = 0; i < 8; i++) {
      record({ exerciseType: 'times-tables', level: 6, accuracy: 1 });
    }
    expect(state().exerciseLevels['times-tables']!.highestUnlocked).toBe(6);
  });

  it('still lets the earlier Times Tables levels open on play alone', () => {
    // Only the boss is fact-gated; the climb up to it must not be blocked.
    for (let i = 0; i < 6; i++) {
      record({ exerciseType: 'times-tables', level: 1, accuracy: 1 });
    }
    expect(state().exerciseLevels['times-tables']!.highestUnlocked).toBeGreaterThan(1);
  });

  it('opens it once enough facts are known cold', () => {
    const stats: FactStats = {};
    allFacts().forEach((k) => {
      // Fast and consistent, genuinely mastered.
      let s;
      for (let i = 0; i < 4; i++) s = applyAttempt(s, true, 900);
      stats[k] = s!;
    });
    setFactStatsProvider(() => stats);

    useProgressStore.setState({
      exerciseLevels: { 'times-tables': { highestUnlocked: 6, currentLevel: 6 } },
    });
    for (let i = 0; i < 8; i++) {
      record({ exerciseType: 'times-tables', level: 6, accuracy: 1 });
    }
    expect(state().exerciseLevels['times-tables']!.highestUnlocked).toBe(7);
  });

  it('leaves levels untouched for exercises with no progression', () => {
    record({ exerciseType: 'word-list-recall' as ExerciseType });
    expect(state().exerciseLevels['mental-math']).toBeUndefined();
  });
});

describe('recordExercise: achievements', () => {
  it('unlocks the first-session achievement exactly once', () => {
    record();
    const afterOne = state().unlockedAchievements.length;
    expect(afterOne).toBeGreaterThan(0);
    record();
    const ids = state().unlockedAchievements.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('takeRestDay: spending a shield deliberately', () => {
  beforeEach(() => useProgressStore.getState().reset());

  const yesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  it('refuses when there is no shield to spend', () => {
    useProgressStore.setState({ recoveryShields: 0, lastActiveDate: yesterday(), streak: 3 });
    expect(useProgressStore.getState().takeRestDay()).toBe(false);
    expect(state().streak).toBe(3);
  });

  it('refuses when today is already covered', () => {
    // Trained today, so there is nothing to protect and a shield would be
    // silently thrown away.
    useProgressStore.setState({ recoveryShields: 2, lastActiveDate: todayStr(), streak: 5 });
    expect(useProgressStore.getState().takeRestDay()).toBe(false);
    expect(state().recoveryShields).toBe(2);
  });

  it('spends one shield and carries the streak forward', () => {
    useProgressStore.setState({ recoveryShields: 2, lastActiveDate: yesterday(), streak: 6 });
    expect(useProgressStore.getState().takeRestDay()).toBe(true);
    expect(state().recoveryShields).toBe(1);
    expect(state().streak).toBe(7);
    expect(state().lastActiveDate).toBe(todayStr());
  });

  it('cannot be spent twice in one day', () => {
    useProgressStore.setState({ recoveryShields: 2, lastActiveDate: yesterday(), streak: 6 });
    useProgressStore.getState().takeRestDay();
    expect(useProgressStore.getState().takeRestDay()).toBe(false);
    expect(state().recoveryShields).toBe(1);
  });

  it('starts a fresh streak when the gap was longer than a day', () => {
    // A rest day cannot resurrect a streak that had already lapsed, it
    // follows the same rule a real training day would.
    useProgressStore.setState({ recoveryShields: 1, lastActiveDate: '2020-01-01', streak: 40 });
    expect(useProgressStore.getState().takeRestDay()).toBe(true);
    expect(state().streak).toBe(1);
  });

  it('a rest day then blocks training from double-counting the streak', () => {
    useProgressStore.setState({ recoveryShields: 1, lastActiveDate: yesterday(), streak: 6 });
    useProgressStore.getState().takeRestDay();
    const afterRest = state().streak;
    record();
    expect(state().streak).toBe(afterRest);
  });
});
