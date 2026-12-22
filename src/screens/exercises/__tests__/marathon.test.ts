import { pickMarathonAnchors } from '../marathon';
import { getAvailableEngines } from '../../../utils/engines';
import { DOMAIN_ORDER } from '../../../constants/domains';

const typesOn = (date: string) => pickMarathonAnchors(date).map((e) => e.meta.type);

describe('pickMarathonAnchors', () => {
  it('picks exactly one exercise per domain', () => {
    // Handing the Marathon every available exercise broke that the moment a
    // domain gained a second one: that domain got double the airtime.
    const domains = pickMarathonAnchors('2026-08-27').map((e) => e.meta.domain);
    expect([...domains].sort()).toEqual([...DOMAIN_ORDER].sort());
  });

  it('is stable for a given day', () => {
    expect(typesOn('2026-08-27')).toEqual(typesOn('2026-08-27'));
  });

  it('does not serve an identical line-up every day', () => {
    // Regression: a sum-of-char-codes seed changed by a fixed even amount from
    // one date to the next, so `% 2` never flipped and a two-engine domain
    // showed the same exercise forever.
    const lineups = new Set([1, 2, 3, 4, 5, 6, 7].map((d) => typesOn(`2026-09-0${d}`).join(',')));
    expect(lineups.size).toBeGreaterThan(1);
  });

  it('rotates which exercise represents a domain across days', () => {
    // Every exercise should get its turn over a month, rather than one being
    // the permanent stand-in for its domain.
    const seen = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      typesOn(`2026-09-${String(d).padStart(2, '0')}`).forEach((t) => seen.add(t));
    }
    expect(seen.size).toBe(getAvailableEngines().length);
  });
});
