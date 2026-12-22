import { SessionInput, createSession, currentStreak } from '../session';
import { MARATHON_ROUNDS, pickMarathonAnchors } from '../marathon';
import { PlayOptions, play, rightAnswer } from './playSession';
import { getEngine } from '../../../utils/engines';
import { DEFAULT_INTENSITY, stepIntensity } from '../../../utils/adaptiveDifficulty';
import { getLevel } from '../../../utils/engines/levelSpec';
import { getProgression } from '../../../utils/engines/progressions';
import { resetRecentItems } from '../../../utils/engines/recentItems';
import { resetFactStatsProvider } from '../../../utils/factMastery';
import type { ExerciseQuestion, ExerciseType, SessionSpec } from '../../../types';

/**
 * Whole sessions, played through the same module the game screen draws.
 *
 * The bugs that got through here were always between the steps: a question
 * attributed to the wrong exercise, a level that never reached the log, a
 * staircase that ran where it shouldn't. So these play and look at what comes
 * out, and don't test the steps on their own.
 */

const DATE = '2026-08-28';
const TIME = { startedAtMs: 1_000, finishedAtMs: 61_000 };

const open = (spec: SessionSpec, over: Partial<SessionInput> = {}) => createSession({
  spec,
  levels: {},
  pitchOf: () => ({ intensity: DEFAULT_INTENSITY, trials: 0 }),
  date: DATE,
  ...over,
});
const atLevel = (exerciseType: ExerciseType, level: number, over?: Partial<SessionInput>) =>
  open({ kind: 'level', exerciseType, level }, over);
/** Mental Math shares its domain with Times Tables, so they take turns. */
const mix = (level: number, over?: Partial<SessionInput>) =>
  open({ kind: 'mix', exerciseType: 'mental-math', level }, over);
const marathon = (over?: Partial<SessionInput>) => open({ kind: 'marathon' }, over);

const finish = (session: ReturnType<typeof open>, options?: PlayOptions) => {
  const answers = play(session, options);
  return { answers, ...session.finish(TIME) };
};
const parTimeAt = (type: ExerciseType, level: number) =>
  getLevel(getProgression(type)!, level)!.vector.parTimeMs!;

beforeEach(() => {
  resetRecentItems();
  resetFactStatsProvider();
});
afterEach(() => jest.restoreAllMocks());

describe('any session', () => {
  it('plays every exercise to the end', () => {
    // A generation or scoring mismatch in any one of them shows up here rather
    // than in a browser.
    (['mental-math', 'times-tables', 'pattern', 'memory-sequence', 'ufov', 'stroop', 'analogies'] as const)
      .forEach((type) => {
        const session = atLevel(type, 1);
        const { result } = finish(session);
        expect({ type, asked: result.questions.length, accuracy: result.accuracy })
          .toEqual({ type, asked: session.total, accuracy: 1 });
      });
  });

  it('stops asking once every question has been answered', () => {
    const session = atLevel('mental-math', 1);
    expect(session.finished).toBe(false);
    play(session);
    expect(session.finished).toBe(true);
    expect(session.ask()).toBeNull();
  });

  it('can only be finished at the end', () => {
    // Leaving part way drops the session. Saving half of one would count it
    // toward the streak, the level and the domain.
    const session = atLevel('mental-math', 1);
    play(session, { stopAfter: 4 });
    expect(() => session.finish(TIME)).toThrow('1 questions left');
  });

  it('counts only the first of two taps', () => {
    // Both land before the screen redraws. Counting the second scored the
    // question twice and skipped the next one.
    const session = atLevel('mental-math', 1);
    const asked = session.ask()!;
    expect(session.answer(rightAnswer(asked), 900)).not.toBeNull();
    expect(session.answer('0', 910)).toBeNull();
    expect(session.results).toHaveLength(1);
    expect(session.ask()!.index).toBe(1);
  });

  it('keeps the same question until it has been answered', () => {
    const session = atLevel('mental-math', 1);
    expect(session.ask()).toBe(session.ask());
  });

  it('gives the screen a new list after each answer, so it redraws', () => {
    const session = atLevel('mental-math', 1);
    const before = session.results;
    play(session, { stopAfter: 1 });
    expect(session.results).not.toBe(before);
    expect(before).toHaveLength(0);
  });

  it('counts a long absence as a minute', () => {
    const session = atLevel('mental-math', 1);
    const [{ result }] = play(session, { stopAfter: 1, tookMs: 45 * 60_000 });
    expect(result.responseTimeMs).toBe(60_000);
  });

  it('times the session by the clock it was given', () => {
    expect(finish(atLevel('mental-math', 1)).result).toMatchObject({
      totalDurationMs: 60_000, completedAt: new Date(TIME.finishedAtMs).toISOString(),
    });
  });

  it('pays more per question on a streak, and starts over on a miss', () => {
    const session = atLevel('pattern', 4);
    const points = play(session, { right: ({ index }) => index !== 5 })
      .map(({ result }) => result.pointsEarned);
    expect(points[2]).toBeGreaterThan(points[0]);
    expect(points[5]).toBe(0);
    expect(points[6]).toBeLessThan(points[4]);
    expect(currentStreak(session.results.slice(0, 5))).toBe(5);
    expect(currentStreak(session.results.slice(0, 6))).toBe(0);
    expect(currentStreak(session.results)).toBe(session.total - 6);
  });

  it('counts the questions a hint was asked for, not the taps', () => {
    const session = atLevel('analogies', 1);
    session.ask();
    session.revealHint();
    session.revealHint();
    expect(finish(session).result.hintsUsed).toBe(1);
  });
});

describe('asking the same thing twice in a row', () => {
  const drawing = (...texts: string[]) => {
    let n = 0;
    return jest.spyOn(getEngine('pattern'), 'generateOne').mockImplementation((): ExerciseQuestion => ({
      id: String(n), displayText: texts[Math.min(n++, texts.length - 1)], choices: ['1'], payload: { answer: 1 },
    }));
  };

  it('draws again', () => {
    drawing('same', 'same', 'same', 'different');
    const session = atLevel('pattern', 1);
    const texts = play(session, { stopAfter: 2 }).map(({ asked }) => asked.question.displayText);
    expect(texts).toEqual(['same', 'different']);
  });

  it('gives up when there is nothing else to draw', () => {
    const draw = drawing('only one');
    play(atLevel('pattern', 1), { stopAfter: 2 });
    expect(draw.mock.calls.length).toBeLessThan(10);
  });

  it('tells two sequences or two flashes apart, though their text is the same', () => {
    (['memory-sequence', 'ufov'] as const).forEach((type) => {
      const draw = jest.spyOn(getEngine(type), 'generateOne');
      const session = atLevel(type, 6);
      play(session);
      // Read as repeats, every question would use up all its redraws.
      expect(draw.mock.calls.length).toBeLessThan(session.total * 2);
    });
  });
});

describe('what an answer adds to the player\'s records', () => {
  it('a times-table fact, right or wrong', () => {
    const answers = play(atLevel('times-tables', 1), { right: ({ index }) => index > 0, tookMs: 900 });
    answers.forEach(({ factAttempt }, i) => {
      expect(factAttempt).toEqual({
        key: expect.stringMatching(/^\d+x\d+$/), correct: i > 0, responseMs: 900,
      });
    });
    expect(play(atLevel('mental-math', 1))[0].factAttempt).toBeUndefined();
  });

  it('a review outcome, for a question that came from a bank', () => {
    const [miss, hit] = play(atLevel('analogies', 1), { right: ({ index }) => index > 0 });
    expect(miss.reviewOutcome).toMatchObject({ key: expect.any(String), correct: false });
    expect(hit.reviewOutcome).toMatchObject({ correct: true });
    expect(play(atLevel('mental-math', 1))[0].reviewOutcome).toBeUndefined();
  });

  it('a mistake, only when it was one, carrying what its review will need', () => {
    const [miss, hit] = play(atLevel('analogies', 1), { right: ({ index }) => index > 0 });
    expect(miss.mistake).toMatchObject({
      exerciseType: 'analogies',
      displayText: miss.asked.question.displayText,
      correctAnswer: miss.result.correctAnswerLabel,
      reviewBucket: miss.reviewOutcome!.bucket,
      reviewKey: miss.reviewOutcome!.key,
    });
    expect(hit.mistake).toBeUndefined();
  });
});

describe('a level session', () => {
  it('asks more the higher the level, and most on a boss round', () => {
    // Pattern has no boss below level 7.
    const totals = [1, 2, 3, 4, 5, 6].map((l) => atLevel('pattern', l).total);
    expect(totals[0]).toBe(5);
    expect([...totals].sort((a, b) => a - b)).toEqual(totals);
    const boss = atLevel('memory-sequence', 7);
    expect(boss.isBossRound).toBe(true);
    expect(boss.total).toBe(15);
  });

  it('carries its level and boss flag into the result', () => {
    expect(finish(atLevel('memory-sequence', 7)).result).toMatchObject({
      exerciseType: 'memory-sequence', level: 7, isBossRound: true, difficulty: 'hard',
    });
  });

  it('is asked at the level\'s own setting when the pitch is at the bottom', () => {
    const session = atLevel('mental-math', 4, { pitchOf: () => ({ intensity: 0, trials: 0 }) });
    const [{ result }] = play(session, { stopAfter: 1 });
    expect(result.parTimeMs).toBe(parTimeAt('mental-math', 4));
    expect(result.difficulty).toBe('medium');
  });

  it('starts at the pitch the player left it at', () => {
    const firstPar = (intensity: number) => {
      const session = atLevel('mental-math', 4, { pitchOf: () => ({ intensity, trials: 50 }) });
      return play(session, { stopAfter: 1 })[0].result.parTimeMs;
    };
    expect(firstPar(1)).toBeLessThan(firstPar(0));
  });

  it('gets harder on a good run and easier on a bad one', () => {
    const [good] = finish(atLevel('pattern', 2)).pitches;
    expect(good).toMatchObject({ exerciseType: 'pattern', level: 2, questionsAnswered: 7 });
    expect(good.intensity).toBeGreaterThan(DEFAULT_INTENSITY);
    const [bad] = finish(atLevel('pattern', 2), { right: () => false }).pitches;
    expect(bad.intensity).toBeLessThan(DEFAULT_INTENSITY);
  });

  it('moves the pitch less for a player it knows well', () => {
    const moved = (trials: number) => {
      const session = atLevel('pattern', 1, { pitchOf: () => ({ intensity: 0.3, trials }) });
      return finish(session).pitches[0].intensity;
    };
    expect(moved(100)).toBeLessThan(moved(0));
    // Each answer counts as one more, so it slows down within a session too.
    expect(moved(12)).toBeLessThan(moved(0));
  });
});

describe('a Mix', () => {
  const levels = { 'mental-math': 6, 'times-tables': 5 };

  it('takes turns through the domain, the launched exercise first', () => {
    const types = finish(mix(4)).answers.map(({ result }) => result.exerciseType);
    expect(types.slice(0, 4)).toEqual(['mental-math', 'times-tables', 'mental-math', 'times-tables']);
  });

  it('is a level session when the domain has only one exercise', () => {
    const { answers } = finish(open({ kind: 'mix', exerciseType: 'pattern', level: 1 }));
    expect(new Set(answers.map(({ result }) => result.exerciseType))).toEqual(new Set(['pattern']));
  });

  it('asks the others at the player\'s own level in each', () => {
    // They used to start at the launched exercise's difficulty: Mental Math at
    // level 1 asked beginner Times Tables of someone on level 5 there.
    const { answers } = finish(mix(1, { levels, pitchOf: () => ({ intensity: 0, trials: 0 }) }));
    const [own, other] = answers;
    expect(own.asked.level).toBe(1);
    expect(own.result.difficulty).toBe('beginner');
    expect(other.asked.level).toBe(5);
    expect(other.result.parTimeMs).toBe(parTimeAt('times-tables', 5));
  });

  it('moves each exercise\'s pitch by its own answers', () => {
    const { pitches } = finish(mix(4, { levels }), {
      right: ({ engine }) => engine.meta.type === 'mental-math',
    });
    const [own, other] = pitches;
    expect(own).toMatchObject({ exerciseType: 'mental-math', level: 4, questionsAnswered: 5 });
    expect(own.intensity).toBeGreaterThan(DEFAULT_INTENSITY);
    expect(other).toMatchObject({ exerciseType: 'times-tables', level: 5, questionsAnswered: 5 });
    expect(other.intensity).toBeLessThan(DEFAULT_INTENSITY);
  });

  it('is filed under the exercise and level it was launched from', () => {
    expect(finish(mix(4, { levels })).result).toMatchObject({ exerciseType: 'mental-math', level: 4 });
  });
});

describe('a Marathon', () => {
  const anchors = pickMarathonAnchors(DATE).map((e) => e.meta.type);

  it('gives the day\'s five exercises four turns each', () => {
    const session = marathon();
    expect(session.total).toBe(20);
    const types = finish(session).answers.map(({ result }) => result.exerciseType);
    expect(types).toEqual(Array.from({ length: MARATHON_ROUNDS }, () => anchors).flat());
  });

  it('has no level of its own', () => {
    const session = marathon();
    expect(session.level).toBeUndefined();
    expect(session.isBossRound).toBe(false);
    expect(finish(session).result.level).toBeUndefined();
  });

  it('asks each exercise at the player\'s level in it, or the first', () => {
    const levels = Object.fromEntries(anchors.slice(1).map((t) => [t, 7]));
    const { answers } = finish(marathon({ levels }));
    answers.forEach(({ asked, result }) => {
      const known = result.exerciseType !== anchors[0];
      expect(asked.level).toBe(known ? 7 : 1);
      expect(result.difficulty).toBe(known ? 'hard' : 'beginner');
    });
  });

  it('adapts each exercise on its own, from where it was left', () => {
    // It used to ask every exercise at the bottom of its level, however far
    // past that the player was.
    const pitchOf = (type: ExerciseType) => ({ intensity: type === anchors[0] ? 0.9 : 0.5, trials: 100 });
    const { pitches } = finish(marathon({ pitchOf }), {
      right: ({ engine }) => engine.meta.type !== anchors[1],
    });
    expect(pitches.map((p) => [p.exerciseType, p.questionsAnswered])).toEqual(anchors.map((t) => [t, 4]));
    const four = (from: number, right: boolean) =>
      [1, 2, 3, 4].reduce((at) => stepIntensity(at, right, 100), from);
    expect(pitches[0].intensity).toBeCloseTo(four(0.9, true));
    expect(pitches[1].intensity).toBeCloseTo(four(0.5, false));
    expect(pitches[2].intensity).toBeCloseTo(four(0.5, true));
  });
});
