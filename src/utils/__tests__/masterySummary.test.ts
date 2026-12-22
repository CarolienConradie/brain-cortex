import { buildMasterySummary, SessionLike } from '../masterySummary';
import { ExerciseType } from '../../types';
import { ExerciseLevelState } from '../../store/progressMigration';
import { LevelProgression } from '../engines/levelSpec';
import {
  __clearProgressionsForTesting,
  __restoreDefaultProgressionsForTesting,
  __setProgressionForTesting,
} from '../engines/progressions';

function progression(
  type: ExerciseType,
  levelsCount: number,
  hintLevel?: 0 | 1 | 2,
): LevelProgression {
  return {
    exerciseType: type,
    levels: Array.from({ length: levelsCount }, (_, i) => ({
      level: i + 1,
      label: `L${i + 1}`,
      mechanics: [],
      vector: hintLevel != null ? { hintLevel } : {},
      unlock: i === levelsCount - 1 ? {} : { minSessions: 1 },
      isBoss: i === levelsCount - 1 && i > 0,
    })),
  };
}

const session = (
  overrides: Partial<SessionLike> & { exerciseType: ExerciseType },
): SessionLike => ({
  accuracy: 0.9,
  isBossRound: false,
  hintsUsed: 0,
  ...overrides,
});

describe('buildMasterySummary', () => {
  beforeEach(() => __clearProgressionsForTesting());
  afterAll(() => __restoreDefaultProgressionsForTesting());

  it('returns zeros + empty rows when no progressions are registered', () => {
    const summary = buildMasterySummary([], {});
    expect(summary.rows).toEqual([]);
    expect(summary.totalLevelsUnlocked).toBe(0);
    expect(summary.totalLevelsAvailable).toBe(0);
    expect(summary.bossSessions).toBe(0);
    expect(summary.noHintSessions).toBe(0);
  });

  it('sums totals across every registered progression', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 6));
    __setProgressionForTesting('memory-sequence', progression('memory-sequence', 7));

    const levels: Partial<Record<ExerciseType, ExerciseLevelState>> = {
      multiplication: { highestUnlocked: 4, currentLevel: 4 },
      'memory-sequence': { highestUnlocked: 3, currentLevel: 3 },
    };
    const summary = buildMasterySummary([], levels);
    expect(summary.totalLevelsAvailable).toBe(13);
    expect(summary.totalLevelsUnlocked).toBe(7);
  });

  it('defaults to highestUnlocked = 1 for exercises with no levelState entry', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 6));
    const summary = buildMasterySummary([], {});
    expect(summary.rows[0].highestUnlocked).toBe(1);
    expect(summary.rows[0].fractionUnlocked).toBeCloseTo(1 / 6, 5);
  });

  it('clamps highestUnlocked above the ladder cap', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 4));
    const summary = buildMasterySummary([], {
      multiplication: { highestUnlocked: 99, currentLevel: 4 },
    });
    expect(summary.rows[0].highestUnlocked).toBe(4);
    expect(summary.rows[0].fractionUnlocked).toBe(1);
  });

  it('ranks rows by fractionUnlocked desc; ties stable on registration order', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 4));
    __setProgressionForTesting('addition', progression('addition', 4));
    __setProgressionForTesting('pattern', progression('pattern', 4));
    const summary = buildMasterySummary([], {
      multiplication: { highestUnlocked: 2, currentLevel: 2 }, // 50%
      addition:       { highestUnlocked: 4, currentLevel: 4 }, // 100%
      pattern:        { highestUnlocked: 1, currentLevel: 1 }, // 25%
    });
    expect(summary.rows.map((r) => r.exerciseType)).toEqual([
      'addition',
      'multiplication',
      'pattern',
    ]);
  });

  it('counts boss-round sessions per exercise', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 4));
    const hist: SessionLike[] = [
      session({ exerciseType: 'multiplication', isBossRound: true }),
      session({ exerciseType: 'multiplication', isBossRound: true }),
      session({ exerciseType: 'multiplication', isBossRound: false }),
    ];
    const summary = buildMasterySummary(hist, {});
    expect(summary.rows[0].bossSessions).toBe(2);
    expect(summary.bossSessions).toBe(2);
  });

  it('only counts no-hint sessions for progressions that actually expose a hint mechanic', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 4));            // no hint mechanic
    __setProgressionForTesting('spelling', progression('spelling', 4, /* hintLevel */ 0));     // has hint mechanic
    const hist: SessionLike[] = [
      session({ exerciseType: 'multiplication', hintsUsed: 0 }),
      session({ exerciseType: 'spelling', hintsUsed: 0 }),
      session({ exerciseType: 'spelling', hintsUsed: 2 }),
    ];
    const summary = buildMasterySummary(hist, {});
    const multRow = summary.rows.find((r) => r.exerciseType === 'multiplication')!;
    const spellRow = summary.rows.find((r) => r.exerciseType === 'spelling')!;
    expect(multRow.noHintSessions).toBe(0);
    expect(multRow.hasHintMechanic).toBe(false);
    expect(spellRow.noHintSessions).toBe(1);
    expect(spellRow.hasHintMechanic).toBe(true);
    expect(summary.noHintSessions).toBe(1);
  });

  it('looks only at the exercise\'s own hints in a Mix', () => {
    __setProgressionForTesting('spelling', progression('spelling', 4, /* hintLevel */ 0));
    const summary = buildMasterySummary([
      session({ exerciseType: 'spelling', hintsUsed: 2, ownShare: { hintsUsed: 0 } }),
      session({ exerciseType: 'spelling', hintsUsed: 2, ownShare: { hintsUsed: 1 } }),
    ], {});
    expect(summary.noHintSessions).toBe(1);
  });

  it('only scans the progressedTypes passed in (when overridden)', () => {
    __setProgressionForTesting('multiplication', progression('multiplication', 4));
    __setProgressionForTesting('addition', progression('addition', 4));
    const summary = buildMasterySummary([], {}, ['multiplication']);
    expect(summary.rows.map((r) => r.exerciseType)).toEqual(['multiplication']);
  });
});
