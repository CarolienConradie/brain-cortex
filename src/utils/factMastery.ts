/**
 * Times-tables fact mastery — the model behind "do I actually know my tables?".
 *
 * The old multiplication drill sampled operands from a range at random. That
 * can't answer the question the player is really asking, because nothing
 * guarantees you ever *see* 7 × 8, let alone that you know it. This module
 * tracks every fact individually and picks the next question from what you're
 * weakest at, so coverage is a property of the drill rather than luck.
 *
 * Facts are stored unordered — 7 × 8 and 8 × 7 are the same fact, because
 * knowing one is knowing the other. The 12 × 12 grid renders symmetrically as
 * a result, which is also how the arithmetic actually works.
 *
 * Pure: no React Native imports, no storage. The zustand store owns
 * persistence and the provider hook below lets engines read live stats
 * without importing the store (which would drag AsyncStorage into unit tests).
 */

export const MAX_TABLE = 12;

/**
 * Reference fluency window for a mid-sized fact. Exported for copy and for
 * tests to anchor against; the live threshold always comes from `fluentMsFor`,
 * which scales it to the fact in hand.
 */
export const FLUENT_MS = 3_500;

/**
 * How fast an answer has to be to count as recall rather than calculation —
 * for this particular fact.
 *
 * A single global threshold was wrong in both directions: it let 2 x 3 pass as
 * "known cold" at a speed that is really still counting, while calling a
 * perfectly fluent 12 x 12 merely "solid". Retrieval time for multiplication
 * facts grows with the size of the problem (the long-established problem-size
 * effect), roughly with the log of the product — so the window does too.
 *
 * The families learned first and retrieved fastest — anything times 1, 2, 5 or
 * 10 — get a tighter window still, because a big product there (9 x 10) says
 * nothing about how hard the fact is.
 */
export function fluentMsFor(a: number, b: number): number {
  const base = 800 + 670 * Math.log(Math.max(1, a * b));
  const easyFamily = EASY_FAMILIES.has(a) || EASY_FAMILIES.has(b);
  const scaled = easyFamily ? base * 0.8 : base;
  // Floor so a trivial fact still allows a moment's reaction time; ceiling so
  // nothing counts as instant recall after four and a half seconds.
  return Math.round(Math.min(4_500, Math.max(1_500, scaled)));
}

const EASY_FAMILIES = new Set([1, 2, 5, 10]);

/** Fluency window for a fact given its canonical key. */
export function fluentMsForKey(key: FactKey): number {
  const { a, b } = parseFactKey(key);
  return fluentMsFor(a, b);
}

/** Consecutive correct answers before a fact stops being "still learning". */
const SOLID_STREAK = 3;

export type FactKey = string;

export interface FactStat {
  attempts: number;
  correct: number;
  /** Consecutive correct answers. Any miss resets it to 0. */
  streak: number;
  /** ISO timestamp of the last attempt. */
  lastSeen: string;
  /** Response time of the most recent *correct* answer, in ms. */
  lastMs?: number;
  /** Fastest correct answer ever, in ms. */
  bestMs?: number;
}

export type FactStats = Record<FactKey, FactStat>;

/**
 * How well a fact is known.
 *   unseen   — never asked
 *   shaky    — missed on the last attempt
 *   learning — getting it right, but not yet consistently
 *   strong   — consistently right, still visibly calculating
 *   mastered — consistently right *and* fast enough to be recall
 */
export type MasteryState = 'unseen' | 'shaky' | 'learning' | 'strong' | 'mastered';

export const MASTERY_ORDER: MasteryState[] = ['unseen', 'shaky', 'learning', 'strong', 'mastered'];

/** Canonical key for a fact. Order-insensitive: 7×8 and 8×7 are one fact. */
export function factKey(a: number, b: number): FactKey {
  return a <= b ? `${a}x${b}` : `${b}x${a}`;
}

/** Parse a canonical key back into its two operands. */
export function parseFactKey(key: FactKey): { a: number; b: number } {
  const [a, b] = key.split('x').map(Number);
  return { a, b };
}

/** Every distinct fact in the 1…12 tables — 78 of them, not 144. */
export function allFacts(max = MAX_TABLE): FactKey[] {
  const keys: FactKey[] = [];
  for (let a = 1; a <= max; a++) {
    for (let b = a; b <= max; b++) keys.push(factKey(a, b));
  }
  return keys;
}

/** Every fact involving at least one of the given tables. */
export function factsForTables(tables: number[], max = MAX_TABLE): FactKey[] {
  const active = new Set(tables);
  const keys: FactKey[] = [];
  for (let a = 1; a <= max; a++) {
    for (let b = a; b <= max; b++) {
      if (active.has(a) || active.has(b)) keys.push(factKey(a, b));
    }
  }
  return keys;
}

/**
 * How well a fact is known.
 *
 * The key is required, not optional: the fluency window scales with the size
 * of the fact, and a caller that omitted it would silently get the middling
 * default — flattering the small facts and penalising the large ones, with
 * nothing to show that it had happened.
 */
export function masteryOf(stat: FactStat | undefined, key: FactKey): MasteryState {
  if (!stat || stat.attempts === 0) return 'unseen';
  if (stat.streak === 0) return 'shaky';
  if (stat.streak < SOLID_STREAK) return 'learning';
  return (stat.lastMs ?? Infinity) <= fluentMsForKey(key) ? 'mastered' : 'strong';
}

/** Apply one answer to a fact's stats. Returns the new stat (does not mutate). */
export function applyAttempt(
  stat: FactStat | undefined,
  correct: boolean,
  responseMs: number,
  now: Date = new Date(),
): FactStat {
  const prev: FactStat = stat ?? { attempts: 0, correct: 0, streak: 0, lastSeen: now.toISOString() };
  return {
    attempts: prev.attempts + 1,
    correct: prev.correct + (correct ? 1 : 0),
    streak: correct ? prev.streak + 1 : 0,
    lastSeen: now.toISOString(),
    lastMs: correct ? responseMs : prev.lastMs,
    bestMs: correct ? Math.min(prev.bestMs ?? Infinity, responseMs) : prev.bestMs,
  };
}

/**
 * How long a fact in each state can rest before it's worth revisiting. Even a
 * mastered fact decays, which is the whole point of coming back daily.
 */
const REVIEW_AFTER_DAYS: Record<MasteryState, number> = {
  unseen: 0,
  shaky: 0,
  learning: 0,
  strong: 1,
  mastered: 4,
};

function daysSince(iso: string | undefined, now: Date): number {
  if (!iso) return Infinity;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return Infinity;
  return (now.getTime() - then) / 86_400_000;
}

/**
 * Selection weight for a fact. Weighted rather than strictly ordered: a hard
 * priority queue would drill the same three misses over and over, which reads
 * as punishment. This biases hard toward weak facts while still mixing in
 * enough of the rest that a session feels like practice, not a penalty box.
 */
export function selectionWeight(
  key: FactKey,
  stats: FactStats,
  now: Date = new Date(),
): number {
  const stat = stats[key];
  const state = masteryOf(stat, key);
  const base = { unseen: 6, shaky: 10, learning: 4, strong: 2, mastered: 1 }[state];
  const overdue = daysSince(stat?.lastSeen, now) >= REVIEW_AFTER_DAYS[state];
  return overdue ? base * 2 : base;
}

/**
 * Pick the next fact to ask. `exclude` keeps a session from asking the same
 * fact twice in a row, which otherwise happens often once the weak set is small.
 */
export function selectNextFact(
  candidates: FactKey[],
  stats: FactStats,
  options: { exclude?: FactKey[]; now?: Date; random?: () => number } = {},
): FactKey {
  if (candidates.length === 0) throw new Error('selectNextFact: no candidate facts');
  const now = options.now ?? new Date();
  const random = options.random ?? Math.random;
  const excluded = new Set(options.exclude ?? []);

  let pool = candidates.filter((k) => !excluded.has(k));
  if (pool.length === 0) pool = candidates;

  const weights = pool.map((k) => selectionWeight(k, stats, now));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = random() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** Counts by mastery state across a set of facts — drives the grid summary. */
export function masterySummary(
  keys: FactKey[],
  stats: FactStats,
): Record<MasteryState, number> {
  const counts: Record<MasteryState, number> = {
    unseen: 0, shaky: 0, learning: 0, strong: 0, mastered: 0,
  };
  keys.forEach((k) => { counts[masteryOf(stats[k], k)] += 1; });
  return counts;
}

/**
 * Combine two fact records, keeping the better-evidenced entry for each fact.
 *
 * The cloud document is otherwise last-write-wins, which is fine for a running
 * XP total but wrong here: train on a tablet in the morning and a phone at
 * night and a whole session's worth of facts would be thrown away. Merging per
 * fact means both devices' work survives.
 */
export function mergeFactStats(a: FactStats, b: FactStats): FactStats {
  const out: FactStats = { ...a };
  Object.entries(b).forEach(([key, stat]) => {
    const mine = out[key];
    if (!mine) { out[key] = stat; return; }
    // More attempts means more recent knowledge of this fact. On a tie, prefer
    // whichever was seen last.
    const theirsWins =
      stat.attempts > mine.attempts ||
      (stat.attempts === mine.attempts && stat.lastSeen > mine.lastSeen);
    out[key] = theirsWins ? stat : mine;
  });
  return out;
}

/** How many of the 78 distinct facts are known cold. Feeds unlock criteria. */
export function masteredCount(stats: FactStats): number {
  return allFacts().filter((k) => masteryOf(stats[k], k) === 'mastered').length;
}

// ─── Live stats provider ────────────────────────────────────────────────────
//
// Engines need the player's real stats to choose a question, but must not
// import the zustand store (that would pull AsyncStorage into every unit test).
// The app wires the real source in at startup; tests inject their own.

let statsProvider: () => FactStats = () => ({});

export function setFactStatsProvider(fn: () => FactStats): void {
  statsProvider = fn;
}

export function currentFactStats(): FactStats {
  return statsProvider();
}

/** Test helper — restores the empty default provider. */
export function resetFactStatsProvider(): void {
  statsProvider = () => ({});
}
