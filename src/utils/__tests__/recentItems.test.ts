import {
  pickFresh,
  hydrate,
  snapshot,
  subscribe,
  resetRecentItems,
  recordOutcome,
  reviewWeight,
  outcomeFor,
} from '../engines/recentItems';

type Item = { id: string };
const bank = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: `i${i}` }));
const keyOf = (x: Item) => x.id;

describe('recentItems', () => {
  beforeEach(() => resetRecentItems());

  it('does not repeat an item until the recent window has moved on', () => {
    const list = bank(30);
    const seen: string[] = [];
    for (let i = 0; i < 19; i++) seen.push(pickFresh('b', list, keyOf).id);
    // Window for a 30-item bank is floor(30 * 0.66) = 19, so no repeats yet.
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('keeps going once every item has been seen', () => {
    const list = bank(10);
    // 40 draws from a 10-item bank must never throw or return undefined.
    for (let i = 0; i < 40; i++) {
      expect(list).toContainEqual(pickFresh('b', list, keyOf));
    }
  });

  it('tracks buckets independently', () => {
    const list = bank(20);
    pickFresh('spelling:easy', list, keyOf);
    pickFresh('spelling:hard', list, keyOf);
    expect(snapshot().history['spelling:easy']).toHaveLength(1);
    expect(snapshot().history['spelling:hard']).toHaveLength(1);
  });

  it('honours a hydrated history, so a restart does not replay yesterday', () => {
    const list = bank(12);
    // Pretend the previous session showed everything but i7.
    hydrate({ b: list.map(keyOf).filter((k) => k !== 'i7') });
    expect(pickFresh('b', list, keyOf).id).toBe('i7');
  });

  it('ignores a malformed snapshot instead of throwing', () => {
    hydrate({ b: 'not-an-array' } as unknown as Record<string, string[]>);
    expect(snapshot().history.b).toBeUndefined();
    expect(() => pickFresh('b', bank(5), keyOf)).not.toThrow();
  });

  it('notifies subscribers so changes can be persisted', () => {
    const seen: number[] = [];
    subscribe((s) => seen.push((s.history.b ?? []).length));
    pickFresh('b', bank(5), keyOf);
    pickFresh('b', bank(5), keyOf);
    expect(seen).toEqual([1, 2]);
  });

  it('throws on an empty bank rather than returning undefined', () => {
    expect(() => pickFresh('b', [], keyOf)).toThrow(/empty list/);
  });
});

describe('spaced review', () => {
  beforeEach(() => resetRecentItems());

  const NOW = new Date('2026-08-28T09:00:00.000Z');
  const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

  it('records streak and lapses per item', () => {
    recordOutcome('spelling:easy', 'receive', false, NOW);
    recordOutcome('spelling:easy', 'receive', true, NOW);
    const o = outcomeFor('spelling:easy', 'receive')!;
    expect(o.streak).toBe(1);
    expect(o.lapses).toBe(1);
  });

  it('resets the streak on any miss', () => {
    ['a', 'b', 'c'].forEach(() => recordOutcome('b', 'x', true, NOW));
    expect(outcomeFor('b', 'x')!.streak).toBe(3);
    recordOutcome('b', 'x', false, NOW);
    expect(outcomeFor('b', 'x')!.streak).toBe(0);
  });

  it('weights a missed item far above one you have cold', () => {
    recordOutcome('b', 'missed', false, daysAgo(1));
    [0, 1, 2].forEach(() => recordOutcome('b', 'known', true, daysAgo(1)));
    expect(reviewWeight('b', 'missed', NOW)).toBeGreaterThan(reviewWeight('b', 'known', NOW) * 3);
  });

  it('keeps a well-known item quiet until its interval elapses', () => {
    // Three correct in a row buys a week off.
    [0, 1, 2].forEach(() => recordOutcome('b', 'known', true, daysAgo(1)));
    const resting = reviewWeight('b', 'known', NOW);
    const overdue = reviewWeight('b', 'known', new Date(NOW.getTime() + 10 * 86_400_000));
    expect(overdue).toBeGreaterThan(resting);
  });

  it('expands the interval as the streak grows', () => {
    // Two days after one correct answer, an item is due. After three correct
    // answers it is not — that expansion is the whole mechanism.
    recordOutcome('b', 'one', true, daysAgo(2));
    [0, 1, 2].forEach(() => recordOutcome('b', 'three', true, daysAgo(2)));
    expect(reviewWeight('b', 'one', NOW)).toBeGreaterThan(reviewWeight('b', 'three', NOW));
  });

  it('surfaces a missed item far more often than chance would', () => {
    const bank = Array.from({ length: 40 }, (_, i) => ({ id: `i${i}` }));
    const keyOf = (x: { id: string }) => x.id;
    recordOutcome('b', 'i7', false, daysAgo(1));

    let hits = 0;
    for (let t = 0; t < 600; t++) {
      resetHistoryOnly();
      if (pickFresh('b', bank, keyOf, NOW).id === 'i7') hits += 1;
    }
    // Uniform selection over 40 items would land here about 15 times, so
    // anything past 40 is the review weighting doing real work. Kept clear of
    // the expected ~60 so ordinary sampling noise can't fail the build.
    expect(hits).toBeGreaterThan(40);
  });

  it('survives a restart, so review schedules are not lost overnight', () => {
    recordOutcome('b', 'x', false, daysAgo(1));
    const saved = JSON.parse(JSON.stringify(snapshot()));
    resetRecentItems();
    hydrate(saved);
    expect(outcomeFor('b', 'x')!.lapses).toBe(1);
  });

  it('reads a pre-review snapshot without losing the rotation history', () => {
    // Older builds persisted a bare history map.
    hydrate({ 'spelling:easy': ['receive', 'separate'] });
    expect(snapshot().history['spelling:easy']).toEqual(['receive', 'separate']);
    expect(snapshot().outcomes).toEqual({});
  });
});

/** Clear only the shown-recently history, keeping review outcomes. */
function resetHistoryOnly() {
  const outcomes = snapshot().outcomes;
  const kept = JSON.parse(JSON.stringify(outcomes));
  hydrate({ history: {}, outcomes: kept });
}
