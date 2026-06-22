import { spellingEngine } from '../engines/spelling';
import { spellingProgression } from '../engines/levels/spelling.levels';
import { DifficultyVector, validateProgression } from '../engines/levelSpec';
import { getProgression } from '../engines/progressions';

describe('spellingEngine — hintLevel knob', () => {
  it('hintLevel 2 (default) shows the meaning as displayText', () => {
    const q = spellingEngine.generateOne('beginner');
    expect(q.payload?.hintLevel).toBe(2);
    expect(q.displayText).toBe(q.payload?.hint);
  });

  it('hintLevel 1 hides the hint behind a generic ask but keeps it on payload', () => {
    const v: DifficultyVector = { hintLevel: 1 };
    const q = spellingEngine.generateOne('beginner', v);
    expect(q.payload?.hintLevel).toBe(1);
    expect(q.displayText).toBe('Find the correctly spelled word');
    // Hint still available so the game screen can reveal it on demand.
    expect(typeof q.payload?.hint).toBe('string');
    expect((q.payload?.hint as string).length).toBeGreaterThan(0);
  });

  it('hintLevel 0 drops the hint from the display but the payload preserves it', () => {
    const v: DifficultyVector = { hintLevel: 0 };
    const q = spellingEngine.generateOne('beginner', v);
    expect(q.payload?.hintLevel).toBe(0);
    expect(q.displayText).toBe('Find the correctly spelled word');
    expect(typeof q.payload?.hint).toBe('string');
  });

  it('correctness is unaffected by hintLevel', () => {
    for (const hintLevel of [0, 1, 2] as const) {
      const q = spellingEngine.generateOne('easy', { hintLevel });
      const answer = q.payload?.answer as string;
      expect(spellingEngine.isCorrect(q, answer)).toBe(true);
      expect(spellingEngine.isCorrect(q, answer + 'x')).toBe(false);
    }
  });

  it('parTimeMs honours the vector when supplied; falls back otherwise', () => {
    expect(spellingEngine.parTimeMs('hard', { parTimeMs: 4_321 })).toBe(4_321);
    expect(spellingEngine.parTimeMs('medium')).toBe(10_000); // legacy table
  });
});

describe('spelling progression', () => {
  it('is a valid progression', () => {
    expect(validateProgression(spellingProgression)).toEqual([]);
  });

  it('is auto-registered (replaces the previous scaffold entry)', () => {
    expect(getProgression('spelling')).toBe(spellingProgression);
  });

  it('peels back the hint across the ladder', () => {
    const levels = spellingProgression.levels.map((l) => l.vector.hintLevel ?? 2);
    // Monotonic non-increasing — hints get scarcer, never more abundant.
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i]).toBeLessThanOrEqual(levels[i - 1]);
    }
    // Top of the ladder offers no hint at all.
    expect(levels[levels.length - 1]).toBe(0);
  });

  it('gates the first hint-button level on no-hint completions', () => {
    const firstHintLevel = spellingProgression.levels.find((l) => l.vector.hintLevel === 1);
    expect(firstHintLevel?.unlock.noHintCompletions).toBeGreaterThan(0);
  });

  it('marks the last level as a boss', () => {
    const top = spellingProgression.levels[spellingProgression.levels.length - 1];
    expect(top.isBoss).toBe(true);
  });
});
