import { equationFixEngine } from '../engines/equationFix';
import { equationFixProgression } from '../engines/levels/equationFix.levels';
import { validateProgression, getLevel } from '../engines/levelSpec';

describe('equationFix vector', () => {
  it('progression is valid', () => {
    expect(validateProgression(equationFixProgression)).toEqual([]);
    expect(equationFixProgression.levels).toHaveLength(6);
    expect(equationFixProgression.levels[5].isBoss).toBe(true);
  });

  it('L1 only uses + and −', () => {
    const vec = getLevel(equationFixProgression, 1)!.vector;
    const questions = equationFixEngine.generate('beginner', 20, vec);
    const ops = questions.map((q) => q.payload?.answer);
    ops.forEach((op) => expect(['+', '−']).toContain(op));
  });

  it('L3 can use all 4 operators', () => {
    const vec = getLevel(equationFixProgression, 3)!.vector;
    const questions = equationFixEngine.generate('medium', 50, vec);
    const ops = new Set(questions.map((q) => q.payload?.answer));
    expect(ops.size).toBeGreaterThanOrEqual(3);
  });

  it('answer is always one of the choices', () => {
    for (let level = 1; level <= 6; level++) {
      const vec = getLevel(equationFixProgression, level)!.vector;
      const q = equationFixEngine.generateOne('medium', vec);
      expect(q.choices).toContain(String(q.payload?.answer));
    }
  });

  it('L5 can generate two-step equations', () => {
    const vec = getLevel(equationFixProgression, 5)!.vector;
    const questions = equationFixEngine.generate('hard', 30, vec);
    const hasParen = questions.some((q) => q.displayText.includes('('));
    expect(hasParen).toBe(true);
  });

  it('parTimeMs reads from vector', () => {
    const vec = getLevel(equationFixProgression, 6)!.vector;
    expect(equationFixEngine.parTimeMs('hard', vec)).toBe(5_000);
  });
});
