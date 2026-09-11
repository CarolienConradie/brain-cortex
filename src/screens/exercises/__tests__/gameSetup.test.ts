import {
  getMarathonQuestionCount,
  getQuestionCount,
  resolveEnginePool,
  resolveLevelSpec,
  resolveQuestionVector,
  generateNonDuplicateQuestion,
} from '../gameSetup';
import { pickMarathonAnchors } from '../gameSetup';
import { getEngine, getAvailableEngines } from '../../../utils/engines';
import { DOMAIN_ORDER } from '../../../constants/domains';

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

  it('marathon: exactly one anchor per domain', () => {
    // The Marathon promises "one round each of Math, Memory, Attention,
    // Reasoning, Language". Handing it every available engine broke that the
    // moment a domain gained a second exercise — that domain got double the
    // airtime, and the pool stopped dividing evenly into the question count.
    const pool = resolveEnginePool({ primary, marathon: true });
    const domains = pool.map((e) => e.meta.domain);
    expect(new Set(domains).size).toBe(domains.length);
    expect(pool.length).toBe(DOMAIN_ORDER.length);
  });

  it('marathon: four full rounds, 20 questions', () => {
    // 4 turns for each of the 5 anchors. Borrowing the legacy 10-question
    // length gave each domain just 2 turns, over in about two minutes.
    const pool = resolveEnginePool({ primary, marathon: true });
    const total = getMarathonQuestionCount(pool.length);
    expect(total).toBe(20);
    // An uneven split would silently give the first domains in the pool more
    // turns than the last.
    expect(total % pool.length).toBe(0);
  });
});

describe('pickMarathonAnchors', () => {
  it('covers every domain that has an engine', () => {
    const domains = pickMarathonAnchors('2026-08-27').map((e) => e.meta.domain);
    expect([...domains].sort()).toEqual([...DOMAIN_ORDER].sort());
  });

  it('is stable for a given day', () => {
    expect(pickMarathonAnchors('2026-08-27').map((e) => e.meta.type))
      .toEqual(pickMarathonAnchors('2026-08-27').map((e) => e.meta.type));
  });

  it('does not serve an identical line-up every day', () => {
    // Regression: a sum-of-char-codes seed changed by a fixed even amount from
    // one date to the next, so `% 2` never flipped and a two-engine domain
    // showed the same exercise forever.
    const lineups = new Set<string>();
    for (let d = 1; d <= 7; d++) {
      lineups.add(
        pickMarathonAnchors(`2026-09-0${d}`).map((e) => e.meta.type).join(','),
      );
    }
    expect(lineups.size).toBeGreaterThan(1);
  });

  it('rotates which engine represents a domain across days', () => {
    // Every exercise should get its turn in the Marathon over a week, rather
    // than one being the permanent stand-in for its domain.
    const seen = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      pickMarathonAnchors(`2026-09-${String(d).padStart(2, '0')}`)
        .forEach((e) => seen.add(e.meta.type));
    }
    expect(seen.size).toBe(getAvailableEngines().length);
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
