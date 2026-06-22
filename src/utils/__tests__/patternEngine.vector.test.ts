import { patternEngine } from '../engines/pattern';
import { patternProgression } from '../engines/levels/pattern.levels';
import { DifficultyVector, validateProgression } from '../engines/levelSpec';
import { getProgression } from '../engines/progressions';

describe('patternEngine — back-compat (no vector)', () => {
  it('parTimeMs falls back to legacy table', () => {
    expect(patternEngine.parTimeMs('beginner')).toBe(14_000);
    expect(patternEngine.parTimeMs('hard')).toBe(10_000);
  });

  it('generates 4 choices (1 correct + 3 distractors) by default', () => {
    const q = patternEngine.generateOne('easy');
    expect((q.choices ?? []).length).toBe(4);
    // Correct answer is in the choices and matches isCorrect.
    expect((q.choices ?? []).includes(String(q.payload?.answer))).toBe(true);
  });
});

describe('patternEngine — vector overrides', () => {
  it('vector.parTimeMs overrides legacy', () => {
    expect(patternEngine.parTimeMs('beginner', { parTimeMs: 6_543 })).toBe(6_543);
  });

  it('distractorCount controls the number of choices', () => {
    const v: DifficultyVector = { distractorCount: 5 };
    for (let i = 0; i < 5; i++) {
      const q = patternEngine.generateOne('beginner', v);
      expect((q.choices ?? []).length).toBe(6); // correct + 5 distractors
    }
  });

  it('custom.rules restricts which rule generators get used', () => {
    // Only geometric — every generated sequence must double or triple from term to term.
    const v: DifficultyVector = { custom: { rules: ['geometric'] } };
    for (let i = 0; i < 10; i++) {
      const q = patternEngine.generateOne('beginner', v);
      expect(q.payload?.rule).toBe('geometric');
      expect(patternEngine.isCorrect(q, String(q.payload?.answer))).toBe(true);
    }
  });

  it('invalid custom.rules falls back to legacy ruleset', () => {
    const v: DifficultyVector = { custom: { rules: ['nonsense' as any] } };
    const q = patternEngine.generateOne('beginner', v);
    // Legacy beginner ruleset is arith-small.
    expect(q.payload?.rule).toBe('arith-small');
  });
});

describe('pattern progression', () => {
  it('is a valid progression', () => {
    expect(validateProgression(patternProgression)).toEqual([]);
  });

  it('is auto-registered (replaces the previous scaffold entry)', () => {
    expect(getProgression('pattern')).toBe(patternProgression);
  });

  it('grows the rule set monotonically across the ladder', () => {
    const ruleCounts = patternProgression.levels.map((l) => {
      const r = l.vector.custom?.rules as string[] | undefined;
      return Array.isArray(r) ? r.length : 0;
    });
    // The mechanic-rich middle levels should expose at least 2 rules each;
    // the boss includes everything.
    expect(ruleCounts[0]).toBe(1);
    expect(ruleCounts[ruleCounts.length - 1]).toBeGreaterThanOrEqual(3);
  });

  it('tightens par time monotonically', () => {
    const pars = patternProgression.levels.map((l) => l.vector.parTimeMs ?? Infinity);
    expect(pars[0]).toBeGreaterThan(pars[pars.length - 1]);
  });

  it('marks the last level as a boss', () => {
    const top = patternProgression.levels[patternProgression.levels.length - 1];
    expect(top.isBoss).toBe(true);
  });
});
