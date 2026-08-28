import { BASELINE_INTERACTIONS, baselineEngines } from '../baselineScript';
import { getAvailableEngines } from '../../../utils/engines';
import { DOMAIN_ORDER } from '../../../constants/domains';

describe('baseline engine selection', () => {
  it('only includes engines the baseline screen can actually draw', () => {
    // Registering an engine whose interaction the baseline can't render gave a
    // first-run user a blank question with no way to answer it. That is exactly
    // what adding Wide Vision (UFOV) did.
    baselineEngines().forEach((e) => {
      expect({ type: e.meta.type, supported: BASELINE_INTERACTIONS.includes(e.meta.interaction) })
        .toEqual({ type: e.meta.type, supported: true });
    });
  });

  it('excludes anything registered with an unsupported interaction', () => {
    const excluded = getAvailableEngines().filter(
      (e) => !BASELINE_INTERACTIONS.includes(e.meta.interaction),
    );
    const included = baselineEngines().map((e) => e.meta.type);
    excluded.forEach((e) => expect(included).not.toContain(e.meta.type));
  });

  it('still covers every cognitive domain', () => {
    // The filter must not quietly drop a whole domain — the baseline's job is
    // to give each one a starting score.
    const covered = new Set(baselineEngines().map((e) => e.meta.domain));
    DOMAIN_ORDER.forEach((d) => {
      expect({ domain: d, covered: covered.has(d) }).toEqual({ domain: d, covered: true });
    });
  });

  it('produces answerable questions for every engine it keeps', () => {
    baselineEngines().forEach((engine) => {
      engine.generate('beginner', 2).forEach((q) => {
        const interaction = q.interaction ?? engine.meta.interaction;
        expect({ type: engine.meta.type, ok: BASELINE_INTERACTIONS.includes(interaction) })
          .toEqual({ type: engine.meta.type, ok: true });
        // Multiple-choice needs options, or there is nothing to tap.
        if (interaction === 'multiple-choice') {
          expect((q.choices ?? []).length).toBeGreaterThan(1);
        }
      });
    });
  });

  it('keeps the baseline short enough to finish', () => {
    // Two questions per engine. Every engine added lengthens the very first
    // thing a new user does, so this is worth noticing when it grows.
    expect(baselineEngines().length).toBeLessThanOrEqual(8);
  });
});
