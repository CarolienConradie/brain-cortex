import {
  getQuestionCount,
  resolveEnginePool,
  resolveLevelSpec,
  resolveQuestionVector,
  generateNonDuplicateQuestion,
} from '../gameSetup';
import { getEngine, getAvailableEngines } from '../../../utils/engines';

describe('getQuestionCount', () => {
  it('boss rounds run 15 questions', () => {
    expect(getQuestionCount(3, true)).toBe(15);
    expect(getQuestionCount(12, true)).toBe(15);
  });

  it('legacy no-level sessions run 10 questions', () => {
    expect(getQuestionCount(undefined, false)).toBe(10);
  });

  it('L1 is a short, gentle 5', () => {
    expect(getQuestionCount(1, false)).toBe(5);
  });

  it('scales up monotonically through the ladder', () => {
    const counts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20].map((l) => getQuestionCount(l, false));
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1]);
    }
  });
});

describe('resolveEnginePool', () => {
  const primary = getEngine('memory-sequence');

  it('default: single-engine pool', () => {
    const pool = resolveEnginePool({ primary });
    expect(pool).toEqual([primary]);
  });

  it('mix: primary leads, siblings follow', () => {
    const pool = resolveEnginePool({ primary, mix: true });
    expect(pool[0]).toBe(primary);
    expect(pool.every((e) => e.meta.domain === primary.meta.domain)).toBe(true);
  });

  it('marathon: every available engine', () => {
    const pool = resolveEnginePool({ primary, marathon: true });
    expect(pool.length).toBe(getAvailableEngines().length);
  });
});

describe('resolveLevelSpec', () => {
  it('returns undefined vector when level is missing', () => {
    const r = resolveLevelSpec({ exerciseType: 'memory-sequence', level: undefined });
    expect(r.vector).toBeUndefined();
    expect(r.isBoss).toBe(false);
  });

  it('reads vector + isBoss from the level spec', () => {
    const r = resolveLevelSpec({ exerciseType: 'memory-sequence', level: 7 });
    expect(r.vector).toBeDefined();
    expect(r.isBoss).toBe(true);
  });
});

describe('resolveQuestionVector', () => {
  const primary = getEngine('memory-sequence');
  const other = getEngine('mental-math');
  const primaryVector = { parTimeMs: 12_000 } as const;

  it('single-mode: primary engine uses shared vector', () => {
    const v = resolveQuestionVector({
      qEngine: primary, primaryEngine: primary, levelVector: primaryVector,
    });
    expect(v).toBe(primaryVector);
  });

  it('mix mode: sibling engines get no vector (fall back to defaults)', () => {
    const v = resolveQuestionVector({
      qEngine: other, primaryEngine: primary, levelVector: primaryVector,
    });
    expect(v).toBeUndefined();
  });

  it('marathon mode: each engine pulls its own level vector', () => {
    const v = resolveQuestionVector({
      qEngine: other,
      primaryEngine: primary,
      levelVector: primaryVector,
      marathon: true,
      marathonLevels: { 'mental-math': 1 } as any,
    });
    // Not the primary's vector — it's mental-math's L1 vector or undefined.
    expect(v).not.toBe(primaryVector);
  });
});

describe('generateNonDuplicateQuestion', () => {
  it('never returns null and always returns a key', () => {
    const primary = getEngine('memory-sequence');
    const r = generateNonDuplicateQuestion({
      qEngine: primary,
      difficulty: 'medium',
      vector: undefined,
      lastKey: '',
    });
    expect(r.question).toBeDefined();
    expect(typeof r.key).toBe('string');
  });

  it('re-rolls when the first attempt collides with lastKey', () => {
    // Stub the engine to return the same key twice then a different one.
    let calls = 0;
    const fakeEngine: any = {
      generateOne: () => {
        calls++;
        return calls < 2
          ? { displayText: 'dup', payload: {} }
          : { displayText: 'fresh', payload: {} };
      },
    };
    const r = generateNonDuplicateQuestion({
      qEngine: fakeEngine,
      difficulty: 'easy',
      vector: undefined,
      lastKey: 'dup',
    });
    expect(r.question.displayText).toBe('fresh');
    expect(calls).toBe(2);
  });

  it('gives up after maxAttempts to avoid infinite loops on tiny question pools', () => {
    const fakeEngine: any = {
      generateOne: () => ({ displayText: 'stuck', payload: {} }),
    };
    const r = generateNonDuplicateQuestion({
      qEngine: fakeEngine,
      difficulty: 'easy',
      vector: undefined,
      lastKey: 'stuck',
      maxAttempts: 2,
    });
    // Returns whatever it last generated even though it duplicates.
    expect(r.question.displayText).toBe('stuck');
  });
});
