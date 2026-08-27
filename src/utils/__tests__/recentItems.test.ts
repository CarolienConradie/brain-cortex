import { pickFresh, hydrate, snapshot, subscribe, resetRecentItems } from '../engines/recentItems';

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
    expect(snapshot()['spelling:easy']).toHaveLength(1);
    expect(snapshot()['spelling:hard']).toHaveLength(1);
  });

  it('honours a hydrated history, so a restart does not replay yesterday', () => {
    const list = bank(12);
    // Pretend the previous session showed everything but i7.
    hydrate({ b: list.map(keyOf).filter((k) => k !== 'i7') });
    expect(pickFresh('b', list, keyOf).id).toBe('i7');
  });

  it('ignores a malformed snapshot instead of throwing', () => {
    hydrate({ b: 'not-an-array' } as unknown as Record<string, string[]>);
    expect(snapshot().b).toBeUndefined();
    expect(() => pickFresh('b', bank(5), keyOf)).not.toThrow();
  });

  it('notifies subscribers so changes can be persisted', () => {
    const seen: number[] = [];
    subscribe((s) => seen.push((s.b ?? []).length));
    pickFresh('b', bank(5), keyOf);
    pickFresh('b', bank(5), keyOf);
    expect(seen).toEqual([1, 2]);
  });

  it('throws on an empty bank rather than returning undefined', () => {
    expect(() => pickFresh('b', [], keyOf)).toThrow(/empty list/);
  });
});
