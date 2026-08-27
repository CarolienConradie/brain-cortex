import {
  FLUENT_MS,
  FactStats,
  allFacts,
  applyAttempt,
  factKey,
  factsForTables,
  masteryOf,
  masterySummary,
  parseFactKey,
  selectNextFact,
  selectionWeight,
} from '../factMastery';

const at = (iso: string) => new Date(iso);
const NOW = at('2026-08-27T09:00:00.000Z');

/** Build a stat by replaying a series of answers. */
function stat(answers: Array<{ ok: boolean; ms?: number }>, lastSeen = NOW.toISOString()) {
  let s;
  for (const a of answers) s = applyAttempt(s, a.ok, a.ms ?? 1_000, new Date(lastSeen));
  return s;
}

describe('fact keys', () => {
  it('treats a x b and b x a as one fact', () => {
    expect(factKey(7, 8)).toBe(factKey(8, 7));
    expect(parseFactKey(factKey(8, 7))).toEqual({ a: 7, b: 8 });
  });

  it('covers the 12 x 12 grid as 78 distinct facts', () => {
    // 144 cells, but the grid is symmetric — 78 unordered pairs.
    expect(allFacts()).toHaveLength(78);
    expect(new Set(allFacts()).size).toBe(78);
    expect(allFacts()).toContain('12x12');
    expect(allFacts()).toContain('1x1');
  });

  it('factsForTables picks every fact touching a table', () => {
    const sevens = factsForTables([7]);
    // 7 x 1 … 7 x 12 — twelve facts, one of which is 7 x 7.
    expect(sevens).toHaveLength(12);
    sevens.forEach((k) => {
      const { a, b } = parseFactKey(k);
      expect(a === 7 || b === 7).toBe(true);
    });
  });
});

describe('mastery states', () => {
  it('starts unseen', () => {
    expect(masteryOf(undefined)).toBe('unseen');
  });

  it('drops to shaky the moment a fact is missed', () => {
    expect(masteryOf(stat([{ ok: true }, { ok: true }, { ok: true }, { ok: false }]))).toBe('shaky');
  });

  it('needs three in a row before it stops being learning', () => {
    expect(masteryOf(stat([{ ok: true }]))).toBe('learning');
    expect(masteryOf(stat([{ ok: true }, { ok: true }]))).toBe('learning');
    expect(masteryOf(stat([{ ok: true }, { ok: true }, { ok: true }]))).not.toBe('learning');
  });

  it('separates "gets it right" from "knows it" on speed', () => {
    // Consistently correct but slow = still calculating, not recall.
    const slow = stat(Array(4).fill({ ok: true, ms: FLUENT_MS + 500 }));
    expect(masteryOf(slow)).toBe('strong');

    const fast = stat(Array(4).fill({ ok: true, ms: FLUENT_MS - 500 }));
    expect(masteryOf(fast)).toBe('mastered');
  });

  it('records the best time but only counts correct answers', () => {
    const s = stat([{ ok: true, ms: 2_000 }, { ok: false, ms: 100 }]);
    expect(s!.bestMs).toBe(2_000);
    expect(s!.correct).toBe(1);
    expect(s!.attempts).toBe(2);
    expect(s!.streak).toBe(0);
  });
});

describe('selection', () => {
  it('weights a missed fact well above a mastered one', () => {
    const stats: FactStats = {
      '7x8': stat([{ ok: false }])!,
      '2x2': stat(Array(4).fill({ ok: true, ms: 900 }))!,
    };
    expect(selectionWeight('7x8', stats, NOW)).toBeGreaterThan(
      selectionWeight('2x2', stats, NOW) * 3,
    );
  });

  it('brings a mastered fact back once it has gone stale', () => {
    const fresh: FactStats = { '2x2': stat(Array(4).fill({ ok: true, ms: 900 }))! };
    const stale: FactStats = {
      '2x2': stat(Array(4).fill({ ok: true, ms: 900 }), '2026-08-01T09:00:00.000Z')!,
    };
    expect(selectionWeight('2x2', stale, NOW)).toBeGreaterThan(
      selectionWeight('2x2', fresh, NOW),
    );
  });

  it('reaches every fact in a table rather than sampling a range', () => {
    // The whole point of the rebuild: the old drill sampled operands from a
    // numeric range, so there was no guarantee you ever met 7 x 8.
    const candidates = allFacts();
    const stats: FactStats = {};
    const seen = new Set<string>();
    for (let i = 0; i < 4_000; i++) {
      const key = selectNextFact(candidates, stats, { now: NOW });
      seen.add(key);
      stats[key] = applyAttempt(stats[key], true, 900, NOW);
    }
    expect(seen.size).toBe(candidates.length);
  });

  it('drills the weak facts far more than the known ones', () => {
    const stats: FactStats = {};
    allFacts().forEach((k) => { stats[k] = stat(Array(4).fill({ ok: true, ms: 900 }))!; });
    stats['7x8'] = stat([{ ok: false }])!;

    let weakHits = 0;
    for (let i = 0; i < 2_000; i++) {
      if (selectNextFact(allFacts(), stats, { now: NOW }) === '7x8') weakHits += 1;
    }
    // Uniform sampling over 78 facts would land here ~26 times.
    expect(weakHits).toBeGreaterThan(100);
  });

  it('avoids repeating an excluded fact', () => {
    const candidates = ['3x4', '5x6'];
    for (let i = 0; i < 20; i++) {
      expect(selectNextFact(candidates, {}, { exclude: ['3x4'], now: NOW })).toBe('5x6');
    }
  });

  it('falls back rather than throwing when everything is excluded', () => {
    expect(selectNextFact(['3x4'], {}, { exclude: ['3x4'], now: NOW })).toBe('3x4');
  });

  it('throws on an empty candidate list instead of returning undefined', () => {
    expect(() => selectNextFact([], {})).toThrow(/no candidate/);
  });
});

describe('masterySummary', () => {
  it('counts every fact exactly once', () => {
    const stats: FactStats = { '7x8': stat([{ ok: false }])! };
    const counts = masterySummary(allFacts(), stats);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(78);
    expect(counts.shaky).toBe(1);
    expect(counts.unseen).toBe(77);
  });
});
