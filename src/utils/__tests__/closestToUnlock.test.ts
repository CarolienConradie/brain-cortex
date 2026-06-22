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
    __setProgressionForTesting('multiplication', progression('multiplication', 2));
    const levels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
      multiplication: { highestUnlocked: 2, currentLevel: 2 },
    };
    expect(pickClosestToUnlock([], levels)).toBeNull();
  });

  it('returns the only candidate when one progression has a next level', () => {
    const prog = progression('multiplication', 4);
    __setProgressionForTesting('multiplication', prog);
    const levels = { multiplication: { highestUnlocked: 1, currentLevel: 1 } };
    const hist: SessionLike[] = [
      session({ exerciseType: 'multiplication' }),
      session({ exerciseType: 'multiplication' }),
    ];
    const result = pickClosestToUnlock(hist, levels);
    expect(result?.exerciseType).toBe('multiplication');
    expect(result?.nextLevel.level).toBe(2);
    // 2/4 sessions → 0.5 progress.
    expect(result?.progressToNext).toBeCloseTo(0.5, 5);
  });

  it('picks the exercise with the highest progressToNext among multiple candidates', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 4));
    __setProgressionForTesting('addition',       progression('addition', 4));

    const levels = {
      multiplication: { highestUnlocked: 1, currentLevel: 1 },
      addition:       { highestUnlocked: 1, currentLevel: 1 },
    };
    // Multiplication: 3/4 sessions; Addition: 1/4 sessions. → multiplication wins.
    const hist: SessionLike[] = [
      session({ exerciseType: 'multiplication' }),
      session({ exerciseType: 'multiplication' }),
      session({ exerciseType: 'multiplication' }),
      session({ exerciseType: 'addition' }),
    ];
    const result = pickClosestToUnlock(hist, levels);
    expect(result?.exerciseType).toBe('multiplication');
    expect(result?.progressToNext).toBeCloseTo(0.75, 5);
  });

  it('only scans the explicitly-passed progressedTypes when provided', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 4));
    __setProgressionForTesting('addition',       progression('addition', 4));
    const levels = {
      multiplication: { highestUnlocked: 1, currentLevel: 1 },
      addition:       { highestUnlocked: 1, currentLevel: 1 },
    };
    const hist: SessionLike[] = [
      session({ exerciseType: 'multiplication' }),
      session({ exerciseType: 'multiplication' }),
      session({ exerciseType: 'multiplication' }),
      session({ exerciseType: 'addition' }),
    ];
    const result = pickClosestToUnlock(hist, levels, ['addition']);
    // Even though multiplication has higher progress, we restricted to addition.
    expect(result?.exerciseType).toBe('addition');
  });

  it('falls back to currentLevel=1 when no levelState entry exists yet', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 2));
    const hist: SessionLike[] = [session({ exerciseType: 'multiplication' })];
    const result = pickClosestToUnlock(hist, {});
    // 1/2 sessions on the inferred default level.
    expect(result?.currentLevel).toBe(1);
    expect(result?.progressToNext).toBeCloseTo(0.5, 5);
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
