import type { CognitiveDomain } from '../../types';
import { getAvailableEngines, ExerciseEngine } from '../../utils/engines';
import { DOMAIN_ORDER } from '../../constants/domains';

/**
 * Full passes a Marathon makes through its anchors, so every domain gets
 * exactly this many turns. Four rounds of five is 20 questions, about four to
 * five minutes at par. It used to run 10: two turns per domain, done in about
 * two minutes, which was too slight to be the day's training.
 */
export const MARATHON_ROUNDS = 4;

/**
 * One anchor per domain: the Marathon's line-up for a day.
 *
 * Not simply "every available exercise": the Marathon promises each of the
 * five domains the same number of turns, and a domain with two exercises in it
 * would otherwise get double the airtime.
 *
 * Which exercise represents a domain rotates by day, so every one gets its
 * turn over a week rather than the same one being picked forever. Variety
 * across days is the point of the format.
 */
export function pickMarathonAnchors(date: string): ExerciseEngine[] {
  const engines = getAvailableEngines();
  const anchors: ExerciseEngine[] = [];
  DOMAIN_ORDER.forEach((domain: CognitiveDomain) => {
    const inDomain = engines.filter((e) => e.meta.domain === domain);
    // Hash the domain in alongside the date so domains rotate independently
    // rather than all flipping on the same day.
    if (inDomain.length > 0) anchors.push(inDomain[hash(`${date}:${domain}`) % inDomain.length]);
  });
  return anchors;
}

/**
 * FNV-1a. A plain sum-of-char-codes doesn't avalanche: consecutive dates
 * differ by a fixed even amount, so `% 2` never flipped and a two-engine
 * domain showed the same exercise every single day.
 */
function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
