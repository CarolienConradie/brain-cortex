/**
 * Cross-session "recently shown" tracking for engines backed by a hand-written
 * item bank (spelling, vocabulary, analogies, sentence-fix).
 *
 * Each of those banks holds only 30–53 entries per difficulty, and a session
 * draws 10–14 questions. Every engine used to keep its own module-level
 * `recentlyShown` array, which meant the history was wiped on every app
 * launch, so the first questions of each day were drawn from the full bank
 * again and the same items came round day after day.
 *
 * This module keeps one shared history that survives restarts. It stays free
 * of React Native imports so the engines remain testable in plain Node; the
 * app wires persistence in at startup via `hydrate()` and `subscribe()`
 * (see src/store/recentItemsPersistence.ts).
 */

/** History per bucket, newest last. */
type History = Record<string, string[]>;

/**
 * What we know about one bank item's recall. Leitner-style: `streak` is the
 * box it sits in, and the box sets how long it may rest before it's worth
 * asking again.
 */
export interface ItemOutcome {
  /** Consecutive correct answers. Any miss resets to 0. */
  streak: number;
  /** Times this item has been missed. One you keep losing stays hot. */
  lapses: number;
  /** ISO timestamp of the last answer. */
  lastSeen: string;
}

type Outcomes = Record<string, ItemOutcome>;

/** The full persisted shape. */
export interface RecentItemsSnapshot {
  history: History;
  outcomes: Outcomes;
}

let history: History = {};
let outcomes: Outcomes = {};
const listeners = new Set<(snapshot: RecentItemsSnapshot) => void>();

/**
 * How long an item may rest, by Leitner box. Expanding intervals are the
 * best-supported way to make recall durable: an item you just missed comes
 * straight back, one you've had right three times waits a week.
 */
const REVIEW_AFTER_DAYS = [0, 1, 3, 7, 14];

function outcomeKey(bucket: string, itemKey: string): string {
  return `${bucket}::${itemKey}`;
}

function daysSince(iso: string | undefined, now: Date): number {
  if (!iso) return Infinity;
  const then = Date.parse(iso);
  return Number.isNaN(then) ? Infinity : (now.getTime() - then) / 86_400_000;
}

/**
 * Record how an item was answered, so it can be scheduled for review.
 *
 * Without this the banks were pure rotation: an item you got wrong was no more
 * likely to come back than one you had cold. Retrieval practice on the things
 * you actually miss is where the value is.
 */
export function recordOutcome(
  bucket: string,
  itemKey: string,
  correct: boolean,
  now: Date = new Date(),
): void {
  const key = outcomeKey(bucket, itemKey);
  const prev = outcomes[key];
  outcomes[key] = {
    streak: correct ? (prev?.streak ?? 0) + 1 : 0,
    lapses: (prev?.lapses ?? 0) + (correct ? 0 : 1),
    lastSeen: now.toISOString(),
  };
  emit();
}

/**
 * Selection weight for an item. Items you've missed and that are due come back
 * hard; items you have cold stay quiet until their interval elapses.
 */
export function reviewWeight(bucket: string, itemKey: string, now: Date = new Date()): number {
  const o = outcomes[outcomeKey(bucket, itemKey)];
  if (!o) return 2; // never answered, worth meeting, but not urgent
  const interval = REVIEW_AFTER_DAYS[Math.min(o.streak, REVIEW_AFTER_DAYS.length - 1)];
  const due = daysSince(o.lastSeen, now) >= interval;
  if (!due) return 1;
  // A lapsed item is the one worth drilling.
  if (o.streak === 0) return 8 + Math.min(o.lapses, 4);
  return 3;
}

/** Read-only view of an item's recall record. */
export function outcomeFor(bucket: string, itemKey: string): ItemOutcome | undefined {
  return outcomes[outcomeKey(bucket, itemKey)];
}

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
  const snap = snapshot();
  for (const l of listeners) l(snap);
}

/**
 * Pick an entry from `list` that hasn't been shown recently, and record it.
 * When every entry is in the recent window (a bank smaller than the window, or
 * a very long streak) the oldest half of that bucket's history is dropped so
 * there is always something fresh to return.
 */
export function pickFresh<T>(
  bucket: string,
  list: T[],
  keyOf: (item: T) => string,
  now: Date = new Date(),
): T {
  if (list.length === 0) throw new Error(`pickFresh: empty list for bucket "${bucket}"`);

  const seen = history[bucket] ?? [];
  let fresh = list.filter((item) => !seen.includes(keyOf(item)));

  if (fresh.length === 0) {
    history[bucket] = seen.slice(Math.ceil(seen.length / 2));
    const stillSeen = history[bucket];
    fresh = list.filter((item) => !stillSeen.includes(keyOf(item)));
    if (fresh.length === 0) fresh = list;
  }

  // Weighted rather than uniform: within the not-recently-shown set, prefer
  // items that are due for review, and especially ones you've missed.
  const weights = fresh.map((item) => reviewWeight(bucket, keyOf(item), now));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = Math.random() * total;
  let entry = fresh[fresh.length - 1];
  for (let i = 0; i < fresh.length; i++) {
    roll -= weights[i];
    if (roll <= 0) { entry = fresh[i]; break; }
  }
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

/**
 * Replace state from a persisted snapshot.
 *
 * Accepts the older bare-history shape too, so an app updating in place keeps
 * the rotation history it already had rather than replaying yesterday.
 */
export function hydrate(saved: RecentItemsSnapshot | History | null | undefined): void {
  if (saved && typeof saved === 'object') {
    const isNewShape = 'history' in saved || 'outcomes' in saved;
    const rawHistory = (isNewShape ? (saved as RecentItemsSnapshot).history : saved) ?? {};
    history = Object.fromEntries(
      Object.entries(rawHistory).filter(([, v]) => Array.isArray(v)),
    ) as History;
    const rawOutcomes = isNewShape ? (saved as RecentItemsSnapshot).outcomes : undefined;
    outcomes = rawOutcomes && typeof rawOutcomes === 'object'
      ? Object.fromEntries(
          Object.entries(rawOutcomes).filter(([, v]) => v && typeof v === 'object'),
        ) as Outcomes
      : {};
  }
}

/** Current state, for persisting. */
export function snapshot(): RecentItemsSnapshot {
  return { history, outcomes };
}

/** Observe changes so they can be written to storage. Returns an unsubscribe. */
export function subscribe(listener: (snapshot: RecentItemsSnapshot) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forget everything. Listeners stay subscribed and are told. */
export function clearRecentItems(): void {
  history = {};
  outcomes = {};
  emit();
}

/** Test helper, clears history and listeners. */
export function resetRecentItems(): void {
  history = {};
  outcomes = {};
  listeners.clear();
}
