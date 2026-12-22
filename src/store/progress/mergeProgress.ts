import { getLevelFromXP } from '../../constants/levels';
import type { ExerciseType } from '../../types';
import { getAdaptiveDifficulty } from '../../utils/difficultyEngine';
import { PUZZLE_XP_REWARD } from '../../utils/puzzleGenerator';
import type { LevelBest, ProgressSnapshot, SessionRecord } from '../progressStore';
import { aggregateBrainScore, creditDomain, DomainStats } from './domains';

// Combining two copies of one player's progress. Pure, no store.

/** How many sessions stay on record. Older ones drop off the front. */
export const HISTORY_LIMIT = 200;

/**
 * Combine this device's progress with another copy of it.
 *
 * Most of a snapshot is running totals that only make sense together, so the
 * newer copy is the base. What the older one has that the base never saw is
 * then added to it: sessions played on another device, or here while offline.
 * An older copy with nothing to add changes nothing.
 *
 * `lastSynced` is what both sides last agreed on, when that's known. It shows
 * which side changed a setting; without it the newer copy decides.
 */
export function mergeProgress(
  mine: ProgressSnapshot,
  theirs: ProgressSnapshot,
  lastSynced?: Pick<ProgressSnapshot, 'researchConsent'> | null,
): ProgressSnapshot {
  const [newer, older] = theirs.updatedAt > mine.updatedAt ? [theirs, mine] : [mine, theirs];
  const merged = addMissing(newer, older);

  let { researchConsent } = newer;
  if (lastSynced) {
    const changedHere = mine.researchConsent !== lastSynced.researchConsent;
    researchConsent = (changedHere ? mine : theirs).researchConsent;
  }

  if (merged === newer && researchConsent === newer.researchConsent) return newer;
  // One past the copy it's built on, so a device still holding that copy sees
  // this one as the newer.
  return { ...merged, researchConsent, updatedAt: newer.updatedAt + 1 };
}

function addMissing(newer: ProgressSnapshot, older: ProgressSnapshot): ProgressSnapshot {
  const missing = missingSessions(newer, older);
  const puzzleMissing = isLater(older.puzzleSolvedDate, newer.puzzleSolvedDate);
  const baselineMissing = older.baselineCompleted && !newer.baselineCompleted;
  const benchmarkMissing = isLater(older.lastBenchmarkDate, newer.lastBenchmarkDate);
  if (!missing.length && !puzzleMissing && !baselineMissing && !benchmarkMissing) return newer;

  const puzzleXp = puzzleMissing ? PUZZLE_XP_REWARD : 0;
  const xp = newer.xp + sumXp(missing) + puzzleXp;

  const today = laterDate(newer.xpEarnedTodayDate, older.xpEarnedTodayDate);
  const xpEarnedToday =
    (newer.xpEarnedTodayDate === today ? newer.xpEarnedToday : 0)
    + sumXp(missing.filter((r) => r.date === today))
    + (older.puzzleSolvedDate === today ? puzzleXp : 0);

  const sessionHistory = [...newer.sessionHistory, ...missing]
    .sort((a, b) => (a.completedAt < b.completedAt ? -1 : a.completedAt > b.completedAt ? 1 : 0))
    .slice(-HISTORY_LIMIT);

  const baselineScores = baselineMissing ? older.baselineScores : newer.baselineScores;
  const domains = creditSessions(newer.domains, missing, sessionHistory);

  const { streak, lastDate: lastActiveDate } = joinRuns(
    { streak: newer.streak, lastDate: newer.lastActiveDate, sessions: newer.sessionHistory },
    { streak: older.streak, lastDate: older.lastActiveDate, sessions: older.sessionHistory },
  );
  const marathon = joinRuns(
    { streak: newer.marathonStreak, lastDate: newer.lastMarathonDate },
    { streak: older.marathonStreak, lastDate: older.lastMarathonDate },
  );

  return {
    ...newer,
    xp,
    level: getLevelFromXP(xp),
    streak,
    lastActiveDate,
    // At worst this hands back a spent shield. The other way round, a player
    // would lose one they had earned.
    recoveryShields: Math.max(newer.recoveryShields, older.recoveryShields),
    totalExercisesCompleted: newer.totalExercisesCompleted + missing.length,
    bestAccuracy: Math.max(newer.bestAccuracy, older.bestAccuracy),
    fastestAvgResponseTimeMs: fastest(newer.fastestAvgResponseTimeMs, older.fastestAvgResponseTimeMs),
    xpEarnedToday,
    xpEarnedTodayDate: today,
    sessionHistory,
    domains,
    brainScore: aggregateBrainScore(domains, baselineScores),
    exerciseLevels: mergeLevels(newer.exerciseLevels, older.exerciseLevels),
    bestPerLevel: mergeBests(newer.bestPerLevel, older.bestPerLevel, missing),
    unlockedAchievements: [
      ...newer.unlockedAchievements,
      ...older.unlockedAchievements.filter(
        (a) => !newer.unlockedAchievements.some((mine) => mine.id === a.id),
      ),
    ],
    baselineCompleted: newer.baselineCompleted || older.baselineCompleted,
    baselineScores,
    puzzleSolvedDate: laterDate(newer.puzzleSolvedDate, older.puzzleSolvedDate),
    lastBenchmarkDate: laterDate(newer.lastBenchmarkDate, older.lastBenchmarkDate),
    lastMarathonDate: marathon.lastDate,
    marathonStreak: marathon.streak,
  };
}

// ─── Sessions ────────────────────────────────────────────────────────────────

const sessionKey = (r: SessionRecord) => `${r.completedAt}|${r.exerciseType}`;
const sumXp = (sessions: SessionRecord[]) => sessions.reduce((sum, r) => sum + r.xpEarned, 0);

/**
 * The sessions `newer` never saw. A full history has dropped its oldest ones,
 * and a copy that still holds those isn't bringing anything new: adding them
 * would pay out their XP a second time.
 */
function missingSessions(newer: ProgressSnapshot, older: ProgressSnapshot): SessionRecord[] {
  const known = new Set(newer.sessionHistory.map(sessionKey));
  const droppedBefore = newer.sessionHistory.length >= HISTORY_LIMIT
    ? newer.sessionHistory[0].completedAt
    : '';
  return older.sessionHistory.filter(
    (r) => !known.has(sessionKey(r)) && r.completedAt > droppedBefore,
  );
}

function creditSessions(
  domains: DomainStats,
  missing: SessionRecord[],
  sessionHistory: SessionRecord[],
): DomainStats {
  const next = { ...domains };
  missing.forEach((r) => {
    (r.parts ?? [{ domain: r.domain, accuracy: r.accuracy, questions: null }]).forEach((credit) => {
      const prev = next[credit.domain];
      const lastPlayed = laterDate(prev?.lastPlayed ?? null, r.date) ?? r.date;
      next[credit.domain] = creditDomain(prev, credit, lastPlayed);
    });
  });
  // As when recording a session: a Marathon doesn't move the difficulty.
  new Set(missing.filter((r) => !r.parts).map((r) => r.domain)).forEach((domain) => {
    const played = sessionHistory.filter((r) => r.domain === domain && !r.parts);
    next[domain] = {
      ...next[domain],
      adaptiveDifficulty: getAdaptiveDifficulty(played, next[domain].adaptiveDifficulty),
    };
  });
  return next;
}

// ─── Streaks ─────────────────────────────────────────────────────────────────

interface Run {
  streak: number;
  lastDate: string | null;
  /** Given when a day can be covered by a shield, so not every day counts. */
  sessions?: SessionRecord[];
}

/**
 * One streak from two. A device that didn't know about yesterday's session
 * starts over at 1 today; put together, the streak never broke.
 */
function joinRuns(a: Run, b: Run): Run {
  const [last, first] = isLater(b.lastDate, a.lastDate) ? [b, a] : [a, b];
  if (!last.lastDate || !first.lastDate) return last;

  const daysBetween = Math.round(
    (Date.parse(last.lastDate) - Date.parse(first.lastDate)) / 86_400_000,
  );
  // The later run has to reach back to where the earlier one stopped.
  if (last.streak < daysBetween) return last;

  const daysAdded = last.sessions
    ? new Set(last.sessions.map((r) => r.date).filter((d) => isLater(d, first.lastDate))).size
    : daysBetween;
  return { ...last, streak: Math.max(last.streak, first.streak + daysAdded) };
}

// ─── Levels and bests ────────────────────────────────────────────────────────

function mergeLevels(
  newer: ProgressSnapshot['exerciseLevels'],
  older: ProgressSnapshot['exerciseLevels'],
): ProgressSnapshot['exerciseLevels'] {
  const merged = { ...newer };
  (Object.keys(older) as ExerciseType[]).forEach((type) => {
    const theirs = older[type]!;
    // An unlock moves the player up to the new level, so the two go together.
    if (theirs.highestUnlocked > (merged[type]?.highestUnlocked ?? 0)) merged[type] = theirs;
  });
  return merged;
}

function mergeBests(
  newer: ProgressSnapshot['bestPerLevel'],
  older: ProgressSnapshot['bestPerLevel'],
  missing: SessionRecord[],
): ProgressSnapshot['bestPerLevel'] {
  const merged = { ...newer };
  (Object.keys(older) as ExerciseType[]).forEach((type) => {
    const bucket: Record<number, LevelBest> = { ...merged[type] };
    Object.entries(older[type]!).forEach(([key, theirs]) => {
      const level = Number(key);
      const mine = bucket[level];
      // A Mix is on record at a level but never counts toward its best.
      const playsMissing = missing.filter(
        (r) => r.exerciseType === type && r.level === level && !r.ownShare,
      ).length;
      bucket[level] = !mine ? theirs : {
        bestScore: Math.max(mine.bestScore, theirs.bestScore),
        bestAccuracy: Math.max(mine.bestAccuracy, theirs.bestAccuracy),
        bestAvgResponseTimeMs: fastest(mine.bestAvgResponseTimeMs, theirs.bestAvgResponseTimeMs),
        stars: mine.stars > theirs.stars ? mine.stars : theirs.stars,
        plays: mine.plays + playsMissing,
        lastPlayedAt: mine.lastPlayedAt > theirs.lastPlayedAt ? mine.lastPlayedAt : theirs.lastPlayedAt,
      };
    });
    merged[type] = bucket;
  });
  return merged;
}

// ─── Small comparisons ───────────────────────────────────────────────────────

/** Stored dates are YYYY-MM-DD, so they compare as text. Null is never later. */
const isLater = (a: string | null, b: string | null) => a !== null && (b === null || a > b);
const laterDate = (a: string | null, b: string | null) => (isLater(b, a) ? b : a);
/** The shorter of two times, where 0 means none recorded yet. */
const fastest = (a: number, b: number) => (a && b ? Math.min(a, b) : a || b);
