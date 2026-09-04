import { useProgressStore } from '../progressStore';
import { setFactStatsProvider, resetFactStatsProvider, applyAttempt, allFacts } from '../../utils/factMastery';
import type { FactStats } from '../../utils/factMastery';
import type { ExerciseType, QuestionResult, SessionResult } from '../../types';

/**
 * `recordExercise` is the app's single write path: XP with its streak
 * multiplier, app levels, per-domain scores, the brain score, session history,
 * level unlocks, per-level bests and achievements all move in one reducer.
 *
 * Its extracted helpers were tested; the reducer that wires them together was
 * not, and it's the place where a mistake costs a player real progress.
 */

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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

describe('recordExercise — counters', () => {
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
});

describe('recordExercise — session history', () => {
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

describe('recordExercise — domains', () => {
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

describe('recordExercise — streaks', () => {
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

describe('recordExercise — level unlocks', () => {
  it('advances the exercise level once the bar is cleared', () => {
    // Pattern L1 needs 2 sessions at 80%+.
    record({ exerciseType: 'pattern', level: 1, accuracy: 1 });
    record({ exerciseType: 'pattern', level: 1, accuracy: 1 });
    expect(state().exerciseLevels.pattern!.highestUnlocked).toBeGreaterThan(1);
  });

  it('never walks a level back after a bad session', () => {
    // highestUnlocked is a ratchet — a bad day must not lock you out.
    record({ exerciseType: 'pattern', level: 1, accuracy: 1 });
    record({ exerciseType: 'pattern', level: 1, accuracy: 1 });
    const peak = state().exerciseLevels.pattern!.highestUnlocked;
    record({ exerciseType: 'pattern', level: 1, accuracy: 0 });
    expect(state().exerciseLevels.pattern!.highestUnlocked).toBe(peak);
  });

  it('holds the Times Tables boss shut until the grid is actually known', () => {
    // The gate sits on level 6, so it guards entry to "Boss: Instant Recall".
    // Sessions and accuracy alone must not open it — a boss named for recall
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
      // Fast and consistent — genuinely mastered.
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

describe('recordExercise — achievements', () => {
  it('unlocks the first-session achievement exactly once', () => {
    record();
    const afterOne = state().unlockedAchievements.length;
    expect(afterOne).toBeGreaterThan(0);
    record();
    const ids = state().unlockedAchievements.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('takeRestDay — spending a shield deliberately', () => {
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
    // A rest day cannot resurrect a streak that had already lapsed — it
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
