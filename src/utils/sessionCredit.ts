import type { CognitiveDomain, ExerciseType, QuestionResult, SessionResult } from '../types';
import type { SessionRecord } from '../store/progressStore';
import type { MasterySessionLike } from './masteryEngine';
import { getEngine } from './engines';

/**
 * Which exercise and domain gets the credit for a session.
 *
 * Most sessions train one domain, so the record's own `exerciseType` and
 * `domain` say everything. The Daily Marathon is the exception: it asks a few
 * questions from each of the five domains but has to be filed under one
 * exercise. Reading that label as the truth credited a whole Marathon to
 * Speed: the other four domains never moved, and an exercise that hadn't been
 * asked about once could unlock its next level on the strength of it.
 *
 * Anything that asks "how is this domain doing?" or "when was this exercise
 * last played?" goes through here rather than reading the label.
 */

/** What one exercise contributed to a session. */
export interface SessionPart {
  exerciseType: ExerciseType;
  domain: CognitiveDomain;
  questions: number;
  accuracy: number;           // 0–1
  avgResponseTimeMs: number;
  totalScore: number;
}

/**
 * Break a session down by exercise when it spanned several domains, else
 * undefined. A Mix rotates through one domain's exercises, so it stays whole:
 * its label is already the right domain. What it says about the level it was
 * played at is a narrower question, see ownShareOf.
 */
export function splitByExercise(questions: readonly QuestionResult[]): SessionPart[] | undefined {
  const parts = [...groupByExercise(questions)].map(([exerciseType, qs]): SessionPart => ({
    exerciseType,
    domain: getEngine(exerciseType).meta.domain,
    questions: qs.length,
    ...averagesOf(qs),
    totalScore: qs.reduce((sum, q) => sum + q.pointsEarned, 0),
  }));
  return new Set(parts.map((p) => p.domain)).size > 1 ? parts : undefined;
}

function groupByExercise(questions: readonly QuestionResult[]): Map<ExerciseType, QuestionResult[]> {
  const byType = new Map<ExerciseType, QuestionResult[]>();
  questions.forEach((q) => {
    byType.set(q.exerciseType, [...(byType.get(q.exerciseType) ?? []), q]);
  });
  return byType;
}

function averagesOf(qs: readonly QuestionResult[]) {
  return {
    accuracy: qs.filter((q) => q.isCorrect).length / qs.length,
    avgResponseTimeMs: Math.round(qs.reduce((sum, q) => sum + q.responseTimeMs, 0) / qs.length),
  };
}

/** How the launched exercise's own questions went, in a Mix. */
export interface OwnShare {
  accuracy: number;           // 0–1
  avgResponseTimeMs: number;
  hintsUsed: number;
}

/**
 * The part of a Mix that counts toward the level it was played at, else
 * undefined: only the launched exercise's questions were asked at that level.
 * Missing Times Tables used to hold back the next level of Mental Math.
 */
export function ownShareOf(
  { exerciseType, questions }: Pick<SessionResult, 'exerciseType' | 'questions'>,
): OwnShare | undefined {
  const byType = groupByExercise(questions);
  const own = byType.get(exerciseType);
  if (!own || byType.size === 1 || splitByExercise(questions)) return undefined;
  return { ...averagesOf(own), hintsUsed: own.filter((q) => q.hintUsed).length };
}

/** The fields every credit carries, whether it's a whole session or a part. */
export type SessionCredit = Pick<
  SessionRecord,
  'exerciseType' | 'domain' | 'accuracy' | 'avgResponseTimeMs' | 'totalScore' | 'date' | 'completedAt'
>;

/** History as one entry per exercise actually played, oldest first. */
export function creditsOf(history: readonly SessionRecord[]): SessionCredit[] {
  return history.flatMap((r): SessionCredit[] =>
    r.parts ? r.parts.map((p) => ({ ...p, date: r.date, completedAt: r.completedAt })) : [r],
  );
}

/** Just enough of a record to say which exercises were played on which day. */
export type SessionPlay = Pick<SessionRecord, 'exerciseType' | 'date'> & {
  parts?: readonly Pick<SessionPart, 'exerciseType'>[];
};

/** The last day each exercise was played, a turn in a Marathon included. */
export function lastPlayedByExercise(
  history: readonly SessionPlay[],
): Partial<Record<ExerciseType, string>> {
  const out: Partial<Record<ExerciseType, string>> = {};
  history.forEach((r) => {
    (r.parts ?? [r]).forEach(({ exerciseType }) => {
      const prev = out[exerciseType];
      if (!prev || r.date > prev) out[exerciseType] = r.date;
    });
  });
  return out;
}

/** The domains trained on a given day. */
export function domainsTrainedOn(history: readonly SessionRecord[], date: string): CognitiveDomain[] {
  return [...new Set(creditsOf(history).filter((c) => c.date === date).map((c) => c.domain))];
}

/**
 * One exercise's sessions as evidence for its level ladder. A Marathon isn't
 * any: it asks four questions per exercise, short of a session at any level.
 * A Mix counts by the exercise's own questions.
 *
 * Records from before levels existed carry no `level`; they count toward the
 * one the player is on now.
 */
export function ladderSessions(
  historyForType: readonly Pick<
    SessionRecord,
    'level' | 'accuracy' | 'avgResponseTimeMs' | 'hintsUsed' | 'isBossRound' | 'parts' | 'ownShare'
  >[],
  currentLevel: number,
): MasterySessionLike[] {
  return historyForType
    .filter((r) => !r.parts)
    .map((r) => ({
      level: r.level ?? currentLevel,
      accuracy: r.accuracy,
      avgResponseTimeMs: r.avgResponseTimeMs,
      hintsUsed: r.hintsUsed,
      isBossRound: r.isBossRound,
      ...r.ownShare,
    }));
}
