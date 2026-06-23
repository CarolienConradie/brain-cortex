import { oddOneOutEngine } from '../engines/oddOneOut';
import { oddOneOutProgression } from '../engines/levels/oddOneOut.levels';
import { validateProgression, getLevel } from '../engines/levelSpec';

describe('oddOneOut vector', () => {
  it('progression is valid', () => {
    expect(validateProgression(oddOneOutProgression)).toEqual([]);
    expect(oddOneOutProgression.levels).toHaveLength(6);
    expect(oddOneOutProgression.levels[5].isBoss).toBe(true);
  });

  it('generates correct number of choices from itemCount', () => {
    const vec = getLevel(oddOneOutProgression, 3)!.vector;
    const q = oddOneOutEngine.generateOne('medium', vec);
    expect(q.choices!.length).toBe(5);
  });

  it('L1 generates 4 choices', () => {
    const vec = getLevel(oddOneOutProgression, 1)!.vector;
    const q = oddOneOutEngine.generateOne('beginner', vec);
    expect(q.choices!.length).toBe(4);
  });

  it('L6 boss generates 7 choices', () => {
    const vec = getLevel(oddOneOutProgression, 6)!.vector;
    const q = oddOneOutEngine.generateOne('hard', vec);
    expect(q.choices!.length).toBe(7);
  });

  it('answer is always in choices', () => {
    for (let level = 1; level <= 6; level++) {
      const vec = getLevel(oddOneOutProgression, level)!.vector;
      const q = oddOneOutEngine.generateOne('medium', vec);
      expect(q.choices).toContain(String(q.payload?.answer));
    }
  });

  it('parTimeMs reads from vector', () => {
    const vec = getLevel(oddOneOutProgression, 4)!.vector;
    expect(oddOneOutEngine.parTimeMs('hard', vec)).toBe(10_000);
  });

  it('payload includes rule label', () => {
    const vec = getLevel(oddOneOutProgression, 1)!.vector;
    const q = oddOneOutEngine.generateOne('beginner', vec);
    expect(q.payload?.rule).toBeDefined();
  });
});
