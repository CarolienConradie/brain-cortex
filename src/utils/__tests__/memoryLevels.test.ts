import { memoryProgression } from '../engines/levels/memory.levels';
import { validateProgression } from '../engines/levelSpec';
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

  it('tightens the study window across the ladder', () => {
    const studyMs = memoryProgression.levels.map((l) => l.vector.studyMs ?? Infinity);
    // First level gives more study time than the last.
    expect(studyMs[0]).toBeGreaterThan(studyMs[studyMs.length - 1]);
  });

  it('introduces each new mechanic at a distinct level', () => {
    const firstWith = (m: string) =>
      memoryProgression.levels.find((l) => l.mechanics.includes(m as never))?.level;
    expect(firstWith('distractors')).toBe(2);
    expect(firstWith('timePressure')).toBe(3);
    expect(firstWith('extraRules')).toBe(4);
    expect(firstWith('abstraction')).toBe(5);
    expect(firstWith('memoryLoad')).toBe(6);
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
