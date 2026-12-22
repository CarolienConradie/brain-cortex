import { LevelProgression } from '../levelSpec';

/**
 * Memory-sequence level progression.
 *
 * Each level introduces a single new mechanic so the difficulty curve is
 * legible to the player and to the engine. The engine generates from `vector`
 * alone; `legacyDifficulty` is there because XP, grading and the session log
 * still read it. Without it every level counted as beginner and paid beginner
 * XP. `vector.custom.recall` and `vector.custom.pool` are memory-specific knobs
 * that don't fit the generic vector.
 *
 * ── The two rules that keep this curve fair ──────────────────────────────
 *
 * 1. STUDY TIME SCALES WITH LENGTH. Study time is a budget for the whole
 *    sequence, so a fixed 2.5s means 833ms per item at length 3 but 250ms at
 *    length 10. The old curve shrank the budget from 1333ms/item at L1 to
 *    220ms/item at L12 *while tripling the length*, two things getting
 *    harder in opposite directions. Every level below now derives studyMs
 *    from a per-item budget that tightens slowly: ~1150ms early, ~800ms at
 *    the top. Keep it that way when adding levels.
 *
 * 2. ONE NEW THING AT A TIME. When a level introduces a mechanic (backward
 *    recall, a new pool), the sequence gets SHORTER, not longer. Length grows
 *    only on levels that introduce nothing new. The old L4 jumped straight to
 *    backward-5, already the average adult backward span, as the very first
 *    taste of reverse recall.
 *
 * Spans are calibrated against typical human working memory: forward span
 * averages ~7 items, backward ~5, and abstract shapes are harder than digits.
 * The L12 ceiling is backward-7, which is a genuinely elite target. The old
 * ceiling was backward-10, which essentially nobody can hit.
 *
 *   L1 baseline
 *   L2 + distractors (same length, distractors are the new thing)
 *   L3 + length
 *   L4 + extra rule: backward recall (length drops back to 3)
 *   L5 + abstraction: colour-coded shapes, forward again
 *   L6 + length on top of L5
 *   L7 BOSS: backward + abstract + monochrome, at a length you've already met
 */
export const memoryProgression: LevelProgression = {
  exerciseType: 'memory-sequence',
  // Endless-mode extension past L12. Tighten par time and grow the sequence
  // by 1 item every 3 tiers, capped at 12 (the pool size). Study time also
  // shortens a little to keep the pressure real.
  extension: {
    parTimeStepMs: 300,
    minParTimeMs: 18_000,
    itemCountStep: 0,           // step handled below via customOverrides
    bossEveryTiers: 6,
    // Every 3rd tier bump the item count via the engine's `custom.length`
    // reader, the memory engine already respects itemCount → sequence length.
  },
  levels: [
    {
      level: 1,
      label: 'Apprentice',
      mechanics: [],
      vector: {
        itemCount: 3,
        distractorCount: 0,
        // 1200ms per item
        studyMs: 3_600,
        parTimeMs: 16_000,
        custom: { recall: 'forward', pool: 'fruits', legacyDifficulty: 'beginner' },
      },
      unlock: { minSessions: 2, minAccuracy: 0.8 },
    },
    {
      level: 2,
      label: 'Sleuth',
      mechanics: ['distractors'],
      vector: {
        itemCount: 3,
        distractorCount: 2,
        // 1200ms per item
        studyMs: 3_600,
        parTimeMs: 17_000,
        // Distractors are the new mechanic, so the length holds at 3.
        custom: { recall: 'forward', pool: 'fruits', legacyDifficulty: 'easy' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'Investigator',
      mechanics: ['distractors', 'memoryLoad'],
      vector: {
        itemCount: 4,
        distractorCount: 2,
        // 1150ms per item
        studyMs: 4_600,
        parTimeMs: 18_000,
        custom: { recall: 'forward', pool: 'fruits', legacyDifficulty: 'medium' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 4,
      label: 'Reverser',
      mechanics: ['distractors', 'extraRules'],
      vector: {
        itemCount: 3,
        distractorCount: 2,
        // 1400ms per item
        studyMs: 4_200,
        parTimeMs: 19_000,
        // First taste of reverse recall, drop back to 3 items so the new
        // rule is the only thing being tested.
        custom: { recall: 'backward', pool: 'fruits', legacyDifficulty: 'medium' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 5,
      label: 'Abstractor',
      mechanics: ['distractors', 'abstraction'],
      vector: {
        itemCount: 4,
        distractorCount: 2,
        // 1150ms per item
        studyMs: 4_600,
        parTimeMs: 20_000,
        // Shapes are harder to subvocalise than fruit names. Colour-coded
        // here and at L6 because abstraction is the *new* mechanic, the
        // player should be fighting the memory load, not the glyphs.
        // Forward recall returns so only one thing is new.
        custom: { recall: 'forward', pool: 'shapes', colorCoded: true, legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 6,
      label: 'Sage',
      mechanics: ['distractors', 'memoryLoad', 'abstraction'],
      vector: {
        itemCount: 5,
        distractorCount: 3,
        // 1100ms per item
        studyMs: 5_500,
        parTimeMs: 22_000,
        custom: { recall: 'forward', pool: 'shapes', colorCoded: true, legacyDifficulty: 'hard' },
      },
      unlock: {
        minSessions: 4,
        minAccuracy: 0.9,
        minStreak: 3,
      },
    },
    {
      level: 7,
      label: 'Boss: Reverse Mirage',
      mechanics: ['distractors', 'extraRules', 'abstraction', 'boss'],
      isBoss: true,
      vector: {
        itemCount: 4,
        distractorCount: 4,
        // 1100ms per item
        studyMs: 4_400,
        parTimeMs: 22_000,
        // Boss = backward + abstract + colour off, but at length 4, which
        // the player already cleared forward at L5. The combination is the
        // test, not an unseen span.
        custom: { recall: 'backward', pool: 'shapes', legacyDifficulty: 'hard' },
      },
      unlock: { bossWinsRequired: 1 },
    },
    {
      level: 8,
      label: 'Mystic',
      // Per-item study budget first tightens here (1100ms → 900ms).
      mechanics: ['abstraction', 'memoryLoad', 'timePressure'],
      vector: {
        itemCount: 5,
        distractorCount: 3,
        // 900ms per item
        studyMs: 4_500,
        parTimeMs: 22_000,
        // Digits, most abstract pool (no visual hook, just rote symbols).
        custom: { recall: 'forward', pool: 'digits', legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 9,
      label: 'Oracle',
      mechanics: ['abstraction', 'extraRules'],
      vector: {
        itemCount: 5,
        distractorCount: 4,
        // 900ms per item
        studyMs: 4_500,
        parTimeMs: 24_000,
        // Backward-5 digits ≈ the average adult backward span. A fair wall
        // to meet at L9, not at L4.
        custom: { recall: 'backward', pool: 'digits', legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 10,
      label: 'Mastermind',
      mechanics: ['abstraction', 'memoryLoad', 'timePressure'],
      vector: {
        itemCount: 6,
        distractorCount: 5,
        // 850ms per item
        studyMs: 5_100,
        parTimeMs: 26_000,
        custom: { recall: 'forward', pool: 'shapes', legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 4, minAccuracy: 0.88, minStreak: 3 },
    },
    {
      level: 11,
      label: 'Champion',
      mechanics: ['abstraction', 'memoryLoad', 'extraRules'],
      vector: {
        itemCount: 6,
        distractorCount: 5,
        // 816ms per item
        studyMs: 4_900,
        parTimeMs: 28_000,
        custom: { recall: 'backward', pool: 'shapes', legacyDifficulty: 'hard' },
      },
      unlock: { minSessions: 4, minAccuracy: 0.9, minStreak: 3 },
    },
    {
      level: 12,
      label: 'Boss: Memory Marathon',
      mechanics: ['distractors', 'extraRules', 'abstraction', 'boss', 'memoryLoad'],
      isBoss: true,
      vector: {
        itemCount: 7,
        distractorCount: 5,
        // 800ms per item
        studyMs: 5_600,
        parTimeMs: 32_000,
        // Ceiling: backward-7 abstract shapes. Elite but humanly reachable.
        custom: { recall: 'backward', pool: 'shapes', legacyDifficulty: 'hard' },
      },
      unlock: {},
    },
  ],
};
