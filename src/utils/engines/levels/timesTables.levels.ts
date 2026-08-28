import { LevelProgression } from '../levelSpec';

/**
 * Times Tables progression — a route to knowing all 144 cells of the 12 × 12
 * grid, not a difficulty dial.
 *
 * Each level *adds* tables rather than swapping them out, so nothing you've
 * learned drops out of rotation. The order follows how the tables are actually
 * learned: the anchors (1, 2, 5, 10) first, then the small ones, then the
 * genuinely hard middle (6, 7, 8), then 9, then 11 and 12.
 *
 * Par times tighten from 9s to 4.5s across the ladder. That matters more here
 * than in other exercises: knowing a table means *recalling* the answer, not
 * computing it, and the mastery model only marks a fact "mastered" once it's
 * answered inside its own fluency window — which scales with the size of the
 * fact (see fluentMsFor in utils/factMastery).
 */
const ANCHORS = [1, 2, 5, 10];

export const timesTablesProgression: LevelProgression = {
  exerciseType: 'times-tables',
  levels: [
    {
      level: 1,
      label: 'Anchors',
      mechanics: [],
      vector: {
        parTimeMs: 9_000,
        custom: { legacyDifficulty: 'beginner', tables: ANCHORS },
      },
      unlock: { minSessions: 2, minAccuracy: 0.85 },
    },
    {
      level: 2,
      label: 'Threes & Fours',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 8_000,
        custom: { legacyDifficulty: 'beginner', tables: [...ANCHORS, 3, 4] },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 3,
      label: 'The Sixes',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 7_500,
        custom: { legacyDifficulty: 'easy', tables: [...ANCHORS, 3, 4, 6] },
      },
      unlock: { minSessions: 3, minAccuracy: 0.85 },
    },
    {
      level: 4,
      label: 'Sevens & Eights',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 7_000,
        // The hardest stretch of the grid — 7 × 8 is the classic sticking point.
        custom: { legacyDifficulty: 'easy', tables: [...ANCHORS, 3, 4, 6, 7, 8] },
      },
      unlock: { minSessions: 4, minAccuracy: 0.85, minStreak: 2 },
    },
    {
      level: 5,
      label: 'The Nines',
      mechanics: ['extraRules'],
      vector: {
        parTimeMs: 6_500,
        custom: { legacyDifficulty: 'medium', tables: [...ANCHORS, 3, 4, 6, 7, 8, 9] },
      },
      unlock: { minSessions: 4, minAccuracy: 0.88, minStreak: 2 },
    },
    {
      level: 6,
      label: 'All Twelve',
      mechanics: ['extraRules', 'timePressure'],
      vector: {
        parTimeMs: 5_500,
        // The full grid: every fact from 1 × 1 to 12 × 12.
        custom: {
          legacyDifficulty: 'medium',
          tables: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        },
      },
      // Sessions and accuracy alone would let you reach the boss having never
      // been asked 7 x 8. Two thirds of the 78 distinct facts has to be known
      // — answered right, three times running, inside the fluency window.
      unlock: { minSessions: 5, minAccuracy: 0.9, minStreak: 3, minItemsMastered: 52 },
    },
    {
      level: 7,
      label: 'Boss: Instant Recall',
      mechanics: ['timePressure', 'boss'],
      isBoss: true,
      vector: {
        // Inside the fluency window — at this par you're recalling, not working
        // it out. Clearing this is what "knowing your tables" means.
        parTimeMs: 4_000,
        custom: {
          legacyDifficulty: 'hard',
          tables: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        },
      },
      unlock: {},
    },
  ],
};
