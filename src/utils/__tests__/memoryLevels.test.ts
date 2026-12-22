import { memoryProgression } from '../engines/levels/memory.levels';
import { validateProgression } from '../engines/levelSpec';
import { getAvailableEngines } from '../engines';
import { getProgression } from '../engines/progressions';

describe('memory progression', () => {
  it('is a valid progression', () => {
    expect(validateProgression(memoryProgression)).toEqual([]);
  });

  it('has 12 contiguous levels', () => {
    expect(memoryProgression.levels.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('grows sequence length monotonically (with intentional plateaus)', () => {
    const lengths = memoryProgression.levels.map((l) => l.vector.itemCount ?? 0);
    for (let i = 1; i < lengths.length; i++) {
      // Length never decreases as you climb (boss intentionally plateaus
      // because it adds other pressure).
      expect(lengths[i]).toBeGreaterThanOrEqual(Math.min(...lengths.slice(0, i)));
    }
    // The ladder ends higher than it starts.
    expect(lengths[lengths.length - 1]).toBeGreaterThan(lengths[0]);
  });

  it('tightens the per-item study budget across the ladder', () => {
    // Study time is a budget for the *whole* sequence, so the meaningful
    // measure is ms per item. A flat or shrinking total while the sequence
    // grows is what made the old curve unplayable.
    const perItem = memoryProgression.levels.map(
      (l) => (l.vector.studyMs ?? 0) / (l.vector.itemCount ?? 1),
    );
    expect(perItem[0]).toBeGreaterThan(perItem[perItem.length - 1]);
    // …but it never collapses. Below ~600ms an item there isn't time to
    // encode anything, however good your memory is.
    perItem.forEach((ms) => expect(ms).toBeGreaterThanOrEqual(600));
  });

  it('never introduces a new mechanic and a longer sequence at once', () => {
    // One new thing at a time: the level where a rule, a symbol pool or a time
    // squeeze first appears must not also push the sequence past the longest
    // one the player has already cleared. `memoryLoad` is exempt, it *is* the
    // length-growth mechanic, and those levels introduce nothing else.
    const seen = new Set<string>(['memoryLoad']);
    let longestSoFar = 0;
    memoryProgression.levels.forEach((level) => {
      const introduces = level.mechanics.filter((m) => !seen.has(m));
      const itemCount = level.vector.itemCount ?? 0;
      if (introduces.length > 0) {
        expect({ level: level.level, introduces, itemCount }).toEqual({
          level: level.level,
          introduces,
          itemCount: Math.min(itemCount, longestSoFar || itemCount),
        });
      }
      introduces.forEach((m) => seen.add(m));
      longestSoFar = Math.max(longestSoFar, itemCount);
    });
  });

  it('keeps the ceiling within human reach', () => {
    // Backward span for abstract symbols tops out around 7 for exceptional
    // players. A ladder that ends above that just stops being completable.
    const last = memoryProgression.levels[memoryProgression.levels.length - 1];
    expect(last.vector.itemCount).toBeLessThanOrEqual(7);
  });

  it('introduces each new mechanic at a distinct level', () => {
    const firstWith = (m: string) =>
      memoryProgression.levels.find((l) => l.mechanics.includes(m as never))?.level;
    expect(firstWith('distractors')).toBe(2);
    expect(firstWith('memoryLoad')).toBe(3);
    expect(firstWith('extraRules')).toBe(4);
    expect(firstWith('abstraction')).toBe(5);
    expect(firstWith('timePressure')).toBe(8);
    expect(firstWith('boss')).toBe(7);
  });

  it('marks level 7 as the first boss', () => {
    const boss = memoryProgression.levels[6];
    expect(boss.isBoss).toBe(true);
    expect(boss.vector.custom?.recall).toBe('backward');
    expect(boss.vector.custom?.pool).toBe('shapes');
  });

  it('marks level 12 as the endgame boss', () => {
    const boss = memoryProgression.levels[11];
    expect(boss.isBoss).toBe(true);
  });

  it('is auto-registered in the progressions registry', () => {
    expect(getProgression('memory-sequence')).toBe(memoryProgression);
  });
});

describe('every exercise on offer', () => {
  it('says how hard each of its levels is', () => {
    // XP, grading and the log read this, and a level that leaves it out is
    // silently treated as beginner. Memory's all did, right up to level 12.
    const missing = getAvailableEngines().flatMap(({ meta }) =>
      (getProgression(meta.type)?.levels ?? [])
        .filter((l) => l.vector.custom?.legacyDifficulty == null)
        .map((l) => `${meta.type} L${l.level}`));
    expect(missing).toEqual([]);
  });
});
