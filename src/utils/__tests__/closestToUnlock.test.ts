import { pickClosestToUnlock, summarizeBlockers, SessionLike } from '../closestToUnlock';
import { LevelProgression } from '../engines/levelSpec';
import {
  __clearProgressionsForTesting,
  __restoreDefaultProgressionsForTesting,
  __setProgressionForTesting,
} from '../engines/progressions';
import { ExerciseType } from '../../types';
import { ExerciseLevelState } from '../../store/progressMigration';

const session = (overrides: Partial<SessionLike> & { exerciseType: ExerciseType }): SessionLike => ({
  accuracy: 1,
  avgResponseTimeMs: 2000,
  level: 1,
  hintsUsed: 0,
  isBossRound: false,
  ...overrides,
});

function progression(type: ExerciseType, minSessions: number): LevelProgression {
  return {
    exerciseType: type,
    levels: [
      { level: 1, label: 'L1', mechanics: [], vector: {}, unlock: { minSessions } },
      { level: 2, label: 'L2', mechanics: [], vector: {}, unlock: {} },
    ],
  };
}

describe('pickClosestToUnlock', () => {
  beforeEach(() => __clearProgressionsForTesting());
  afterAll(() => __restoreDefaultProgressionsForTesting());

  it('returns null when no progressions are registered', () => {
    expect(pickClosestToUnlock([], {})).toBeNull();
  });

  it('returns null when every registered progression is already at the top', () => {
    __setProgressionForTesting('pattern', progression('pattern', 2));
    const levels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
      pattern: { highestUnlocked: 2, currentLevel: 2 },
    };
    expect(pickClosestToUnlock([], levels)).toBeNull();
  });

  it('returns the only candidate when one progression has a next level', () => {
    const prog = progression('pattern', 4);
    __setProgressionForTesting('pattern', prog);
    const levels = { pattern: { highestUnlocked: 1, currentLevel: 1 } };
    const hist: SessionLike[] = [
      session({ exerciseType: 'pattern' }),
      session({ exerciseType: 'pattern' }),
    ];
    const result = pickClosestToUnlock(hist, levels);
    expect(result?.exerciseType).toBe('pattern');
    expect(result?.nextLevel.level).toBe(2);
    // 2/4 sessions → 0.5 progress.
    expect(result?.progressToNext).toBeCloseTo(0.5, 5);
  });

  it('picks the exercise with the highest progressToNext among multiple candidates', () => {
    __setProgressionForTesting('pattern', progression('pattern', 4));
    __setProgressionForTesting('stroop',       progression('stroop', 4));

    const levels = {
      pattern: { highestUnlocked: 1, currentLevel: 1 },
      stroop:         { highestUnlocked: 1, currentLevel: 1 },
    };
    // Pattern: 3/4 sessions; Stroop: 1/4 sessions. → pattern wins.
    const hist: SessionLike[] = [
      session({ exerciseType: 'pattern' }),
      session({ exerciseType: 'pattern' }),
      session({ exerciseType: 'pattern' }),
      session({ exerciseType: 'stroop' }),
    ];
    const result = pickClosestToUnlock(hist, levels);
    expect(result?.exerciseType).toBe('pattern');
    expect(result?.progressToNext).toBeCloseTo(0.75, 5);
  });

  it('only scans the explicitly-passed progressedTypes when provided', () => {
    __setProgressionForTesting('pattern', progression('pattern', 4));
    __setProgressionForTesting('stroop',       progression('stroop', 4));
    const levels = {
      pattern: { highestUnlocked: 1, currentLevel: 1 },
      stroop:         { highestUnlocked: 1, currentLevel: 1 },
    };
    const hist: SessionLike[] = [
      session({ exerciseType: 'pattern' }),
      session({ exerciseType: 'pattern' }),
      session({ exerciseType: 'pattern' }),
      session({ exerciseType: 'stroop' }),
    ];
    const result = pickClosestToUnlock(hist, levels, ['stroop']);
    // Even though pattern has higher progress, we restricted to stroop.
    expect(result?.exerciseType).toBe('stroop');
  });

  it('falls back to currentLevel=1 when no levelState entry exists yet', () => {
    __setProgressionForTesting('pattern', progression('pattern', 2));
    const hist: SessionLike[] = [session({ exerciseType: 'pattern' })];
    const result = pickClosestToUnlock(hist, {});
    // 1/2 sessions on the inferred default level.
    expect(result?.currentLevel).toBe(1);
    expect(result?.progressToNext).toBeCloseTo(0.5, 5);
  });
});

describe('pickClosestToUnlock — retired engines', () => {
  beforeEach(() => __clearProgressionsForTesting());
  afterAll(() => __restoreDefaultProgressionsForTesting());

  it('skips exercises that are no longer in the Train list', () => {
    // `multiplication` is a registered progression on a hidden engine — kept
    // so old sessions still render. Home was prompting the player to unlock
    // a level on it, which they can't reach.
    __setProgressionForTesting('multiplication', progression('multiplication', 4));
    const levels = { multiplication: { highestUnlocked: 1, currentLevel: 1 } };
    const hist: SessionLike[] = [session({ exerciseType: 'multiplication' })];
    expect(pickClosestToUnlock(hist, levels)).toBeNull();
  });

  it('still honours an explicit type list, hidden or not', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 4));
    const levels = { multiplication: { highestUnlocked: 1, currentLevel: 1 } };
    const hist: SessionLike[] = [session({ exerciseType: 'multiplication' })];
    expect(pickClosestToUnlock(hist, levels, ['multiplication'])?.exerciseType)
      .toBe('multiplication');
  });
});

describe('summarizeBlockers', () => {
  it('returns empty string when no blockers', () => {
    expect(summarizeBlockers([])).toBe('');
  });

  it('joins formatted blockers up to the limit', () => {
    const out = summarizeBlockers([
      { kind: 'minSessions', have: 2, need: 4 },
      { kind: 'minAccuracy', have: 0.84, need: 0.9 },
      { kind: 'minStreak',   have: 0, need: 3 },
    ], 2);
    expect(out).toBe('2/4 sessions · 84/90% accuracy');
  });
});
