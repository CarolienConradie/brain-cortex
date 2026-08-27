/**
 * Cross-session "recently shown" tracking for engines backed by a hand-written
 * item bank (spelling, vocabulary, analogies, sentence-fix).
 *
 * Each of those banks holds only 30–53 entries per difficulty, and a session
 * draws 10–14 questions. Every engine used to keep its own module-level
 * `recentlyShown` array, which meant the history was wiped on every app
 * launch — so the first questions of each day were drawn from the full bank
 * again and the same items came round day after day.
 *
 * This module keeps one shared history that survives restarts. It stays free
 * of React Native imports so the engines remain testable in plain Node; the
 * app wires persistence in at startup via `hydrate()` and `subscribe()`
 * (see src/store/recentItemsPersistence.ts).
 */

/** History per bucket, newest last. */
type History = Record<string, string[]>;

let history: History = {};
let hydrated = false;
const listeners = new Set<(snapshot: History) => void>();

/**
 * How much of a bank to hold back. Two thirds keeps repeats rare while still
 * leaving a third of the bank to draw from, so picks never become predictable.
 * The floor matters for the smallest banks (30 entries), the ceiling stops a
 * large bank from carrying a history nobody benefits from.
 */
function windowFor(bankSize: number): number {
  return Math.max(8, Math.min(60, Math.floor(bankSize * 0.66)));
}

function emit() {
  for (const l of listeners) l(history);
}

/**
 * Pick an entry from `list` that hasn't been shown recently, and record it.
 * When every entry is in the recent window (a bank smaller than the window, or
 * a very long streak) the oldest half of that bucket's history is dropped so
 * there is always something fresh to return.
 */
export function pickFresh<T>(bucket: string, list: T[], keyOf: (item: T) => string): T {
  if (list.length === 0) throw new Error(`pickFresh: empty list for bucket "${bucket}"`);

  const seen = history[bucket] ?? [];
  let fresh = list.filter((item) => !seen.includes(keyOf(item)));

  if (fresh.length === 0) {
    history[bucket] = seen.slice(Math.ceil(seen.length / 2));
    const stillSeen = history[bucket];
    fresh = list.filter((item) => !stillSeen.includes(keyOf(item)));
    if (fresh.length === 0) fresh = list;
  }

  const entry = fresh[Math.floor(Math.random() * fresh.length)];
  const next = [...(history[bucket] ?? []), keyOf(entry)];
  const limit = windowFor(list.length);
  history[bucket] = next.length > limit ? next.slice(next.length - limit) : next;
  emit();
  return entry;
}

/**
 * Recency check for *generated* content (pattern sequences, and anything else
 * whose questions aren't drawn from a fixed bank). There's no list to filter,
 * so callers generate, ask, and re-roll on a hit.
 */
export function wasShownRecently(bucket: string, item: unknown): boolean {
  return (history[bucket] ?? []).includes(keyify(item));
}

/** Record generated content as shown. Pairs with `wasShownRecently`. */
export function markShown(bucket: string, item: unknown, limit = 40): void {
  const next = [...(history[bucket] ?? []), keyify(item)];
  history[bucket] = next.length > limit ? next.slice(next.length - limit) : next;
  emit();
}

function keyify(item: unknown): string {
  return Array.isArray(item) ? item.join(',') : String(item);
}

/** Replace the history with a previously persisted snapshot. */
export function hydrate(snapshot: History | null | undefined): void {
  if (snapshot && typeof snapshot === 'object') {
    history = Object.fromEntries(
      Object.entries(snapshot).filter(([, v]) => Array.isArray(v)),
    ) as History;
  }
  hydrated = true;
}

export function isHydrated(): boolean {
  return hydrated;
}

/** Current history, for persisting. */
export function snapshot(): History {
  return history;
}

/** Observe changes so they can be written to storage. Returns an unsubscribe. */
export function subscribe(listener: (snapshot: History) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test helper — clears history and listeners. */
export function resetRecentItems(): void {
  history = {};
  hydrated = false;
  listeners.clear();
}
