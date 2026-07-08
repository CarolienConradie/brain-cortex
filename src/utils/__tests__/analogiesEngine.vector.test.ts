import { analogiesEngine } from '../engines/analogies';
import { analogiesProgression } from '../engines/levels/analogies.levels';
import { validateProgression, getLevel } from '../engines/levelSpec';

describe('analogies vector', () => {
  it('progression is valid', () => {
    expect(validateProgression(analogiesProgression)).toEqual([]);
    expect(analogiesProgression.levels).toHaveLength(12);
    // Two bosses: the mid-ladder boss at L6, and the endgame boss at L12.
    expect(analogiesProgression.levels[5].isBoss).toBe(true);
    expect(analogiesProgression.levels[11].isBoss).toBe(true);
  });

  it('L1 generates 4 choices (3 distractors + answer)', () => {
    const vec = getLevel(analogiesProgression, 1)!.vector;
    const q = analogiesEngine.generateOne('beginner', vec);
    expect(q.choices!.length).toBe(4);
  });

  it('L4 generates 6 choices (5 distractors + answer)', () => {
    const vec = getLevel(analogiesProgression, 4)!.vector;
    const q = analogiesEngine.generateOne('hard', vec);
    expect(q.choices!.length).toBe(6);
  });

  it('answer is always in choices', () => {
    for (let level = 1; level <= 6; level++) {
      const vec = getLevel(analogiesProgression, level)!.vector;
      const q = analogiesEngine.generateOne('medium', vec);
      expect(q.choices).toContain(String(q.payload?.answer));
    }
  });

  it('L1 carries hintLevel 2', () => {
    const vec = getLevel(analogiesProgression, 1)!.vector;
    const q = analogiesEngine.generateOne('beginner', vec);
    expect(q.payload?.hintLevel).toBe(2);
  });

  it('L3+ carries hintLevel 0', () => {
    const vec = getLevel(analogiesProgression, 3)!.vector;
    const q = analogiesEngine.generateOne('medium', vec);
    expect(q.payload?.hintLevel).toBe(0);
  });

  it('parTimeMs reads from vector', () => {
    const vec = getLevel(analogiesProgression, 6)!.vector;
    expect(analogiesEngine.parTimeMs('hard', vec)).toBe(5_000);
  });
});
