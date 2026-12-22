import { evaluateLevelUnlock } from '../levelUnlocks';
import { getProgression } from '../../../utils/engines/progressions';
import type { LevelProgression } from '../../../utils/engines/levelSpec';
import type { SessionRecord } from '../../progressStore';

// Use a real progression, testing against the shipping data catches drift
// (e.g. unlock criteria tweaks) that a hand-rolled fake would silently allow.
const memoryProgression = getProgression('memory-sequence')!;

const passingSession = (level: number): Pick<SessionRecord, 'level' | 'accuracy' | 'avgResponseTimeMs' | 'hintsUsed' | 'isBossRound'> => ({
  level,
  accuracy: 1.0,
  avgResponseTimeMs: 2000,
  hintsUsed: 0,
  isBossRound: false,
});

describe('evaluateLevelUnlock', () => {
  it('does not unlock a new level on the first session', () => {
    const r = evaluateLevelUnlock({
      exerciseType: 'memory-sequence',
      playedLevel: 1,
      progression: memoryProgression,
      prevState: undefined,
      historyForType: [passingSession(1)],
    });
    // First-time state defaults to { highest: 1, current: 1 }; no unlock event.
    expect(r.newUnlock).toBeNull();
    expect(r.levelState.highestUnlocked).toBe(1);
    expect(r.levelState.currentLevel).toBe(1);
  });

  it('unlocks the next level after enough perfect sessions', () => {
    // L1 requires 2 sessions at ≥ 80% accuracy per memoryProgression.
    const history = [passingSession(1), passingSession(1), passingSession(1)];
    const r = evaluateLevelUnlock({
      exerciseType: 'memory-sequence',
      playedLevel: 1,
      progression: memoryProgression,
      prevState: { highestUnlocked: 1, currentLevel: 1 },
      historyForType: history,
    });
    expect(r.levelState.highestUnlocked).toBe(2);
    expect(r.newUnlock).toEqual({ type: 'memory-sequence', fromLevel: 1, toLevel: 2 });
  });

  it('auto-advances currentLevel when player was at the ceiling', () => {
    const r = evaluateLevelUnlock({
      exerciseType: 'memory-sequence',
      playedLevel: 1,
      progression: memoryProgression,
      prevState: { highestUnlocked: 1, currentLevel: 1 }, // at ceiling
      historyForType: [passingSession(1), passingSession(1), passingSession(1)],
    });
    expect(r.levelState.currentLevel).toBe(2);
  });

  it('does NOT auto-advance currentLevel when replaying below the ceiling', () => {
    // Player is at ceiling L3 but chose to replay L1. New unlock (L2 → L3
    // wouldn't apply here; use a scenario with room). Simpler: ceiling L2,
    // player picked L1, session unlocks L3, currentLevel must remain L1.
    const r = evaluateLevelUnlock({
      exerciseType: 'memory-sequence',
      playedLevel: 1,
      progression: memoryProgression,
      prevState: { highestUnlocked: 2, currentLevel: 1 }, // deliberately at 1
      historyForType: [passingSession(1), passingSession(1), passingSession(1)],
    });
    expect(r.levelState.currentLevel).toBe(1); // player's choice respected
    expect(r.levelState.highestUnlocked).toBeGreaterThanOrEqual(2);
  });

  it('ratchets highestUnlocked: never lowers it', () => {
    // Even with an empty history, the previous ceiling is preserved.
    const r = evaluateLevelUnlock({
      exerciseType: 'memory-sequence',
      playedLevel: 1,
      progression: memoryProgression,
      prevState: { highestUnlocked: 5, currentLevel: 1 },
      historyForType: [],
    });
    expect(r.levelState.highestUnlocked).toBe(5);
    expect(r.newUnlock).toBeNull();
  });

  it('emits no newUnlock when highestUnlocked does not change', () => {
    const r = evaluateLevelUnlock({
      exerciseType: 'memory-sequence',
      playedLevel: 1,
      progression: memoryProgression,
      prevState: { highestUnlocked: 3, currentLevel: 2 },
      historyForType: [passingSession(1)],
    });
    expect(r.newUnlock).toBeNull();
  });
});

describe('evaluateLevelUnlock: mastery context is enforced, not just displayed', () => {
  const progression: LevelProgression = {
    exerciseType: 'times-tables',
    levels: [
      {
        level: 1,
        label: 'One',
        mechanics: [],
        vector: {},
        unlock: { minSessions: 1, minItemsMastered: 52 },
      },
      { level: 2, label: 'Two', mechanics: [], vector: {}, unlock: {} },
    ],
  };
  const history = [{ level: 1, accuracy: 1, avgResponseTimeMs: 800 }];

  it('withholds the unlock when too few facts are known', () => {
    // This is the path that actually grants levels. If the context were
    // dropped here the criterion would show on the ladder but never bite.
    const r = evaluateLevelUnlock({
      exerciseType: 'times-tables',
      playedLevel: 1,
      progression,
      prevState: undefined,
      historyForType: history,
      context: { itemsMastered: 12 },
    });
    expect(r.levelState.highestUnlocked).toBe(1);
    expect(r.newUnlock).toBeNull();
  });

  it('grants it once the grid is known', () => {
    const r = evaluateLevelUnlock({
      exerciseType: 'times-tables',
      playedLevel: 1,
      progression,
      prevState: undefined,
      historyForType: history,
      context: { itemsMastered: 60 },
    });
    expect(r.levelState.highestUnlocked).toBe(2);
    expect(r.newUnlock).toEqual({ type: 'times-tables', fromLevel: 1, toLevel: 2 });
  });

  it('fails closed when no context is supplied', () => {
    const r = evaluateLevelUnlock({
      exerciseType: 'times-tables',
      playedLevel: 1,
      progression,
      prevState: undefined,
      historyForType: history,
    });
    expect(r.levelState.highestUnlocked).toBe(1);
  });
});
