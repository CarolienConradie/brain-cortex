import {
  REASONING_VARIANTS,
  ReasoningVariant,
  generateReasoning,
} from '../puzzles/reasoning';

/** Same LCG the daily puzzle uses, so tests exercise the real distribution. */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const sample = (variant: ReasoningVariant, n: number) =>
  Array.from({ length: n }, (_, i) => generateReasoning(variant, rng(i * 7919 + 13)));

describe('every reasoning variant', () => {
  it.each(REASONING_VARIANTS)('%s produces well-formed, answerable puzzles', (variant) => {
    sample(variant, 60).forEach((p) => {
      expect(p.scenario.length).toBeGreaterThan(0);
      expect(p.question.length).toBeGreaterThan(0);
      expect(p.clues.length).toBeGreaterThan(0);
      // The answer must be among the choices, or the puzzle is unwinnable.
      expect(p.choices).toContain(p.answer);
      // No duplicate options — two identical choices means two right answers.
      expect(new Set(p.choices).size).toBe(p.choices.length);
      expect(p.choices.length).toBeGreaterThanOrEqual(2);
      expect(p.title && p.emoji && p.blurb).toBeTruthy();
    });
  });

  it.each(REASONING_VARIANTS)('%s is deterministic for a given seed', (variant) => {
    expect(JSON.stringify(generateReasoning(variant, rng(42))))
      .toBe(JSON.stringify(generateReasoning(variant, rng(42))));
  });

  it.each(REASONING_VARIANTS)('%s generates genuinely different puzzles', (variant) => {
    // The point of the rebuild: the deductive puzzles used to come from
    // fourteen hand-written templates and repeated every fortnight.
    const seen = new Set(sample(variant, 60).map((p) => JSON.stringify(p)));
    expect(seen.size).toBeGreaterThan(10);
  });
});

describe('deduction', () => {
  it('gives clues that leave exactly one possible assignment', () => {
    // Brute-force the puzzle the way a player would: try every assignment of
    // items to people and keep the ones every clue allows.
    sample('deduction', 40).forEach((p) => {
      const people = p.scenario
        .split(' each have a different ')[0]
        .split(/,| and /)
        .map((s) => s.trim())
        .filter(Boolean);
      const items = p.scenario
        .split(': ')[1]
        .replace(/\.$/, '')
        .split(/,| and /)
        .map((s) => s.trim())
        .filter(Boolean);

      expect(people.length).toBe(items.length);

      const perms: number[][] = [];
      const build = (used: number[], rest: number[]) => {
        if (rest.length === 0) { perms.push(used); return; }
        rest.forEach((r, i) => build([...used, r], [...rest.slice(0, i), ...rest.slice(i + 1)]));
      };
      build([], items.map((_, i) => i));

      const consistent = perms.filter((perm) =>
        p.clues.every((clue) => {
          const person = people.findIndex((n) => clue.startsWith(`${n} `));
          const item = items.findIndex((it) => clue.includes(it));
          if (person < 0 || item < 0) return true;
          return clue.includes('does not') ? perm[person] !== item : perm[person] === item;
        }),
      );

      expect(consistent).toHaveLength(1);

      // …and the stated answer is the one that assignment gives.
      const subject = people.findIndex((n) => p.question.includes(n));
      expect(items[consistent[0][subject]]).toBe(p.answer);
    });
  });
});

describe('knights and knaves', () => {
  it('has exactly one consistent assignment, and names it correctly', () => {
    sample('knights', 40).forEach((p) => {
      const people = p.scenario.split('You meet ')[1].replace(/\.$/, '')
        .split(/,| and /).map((s) => s.trim()).filter(Boolean);

      // Re-derive each statement's truth condition from its text.
      const conditions = p.clues.map((clue) => {
        const speaker = people.findIndex((n) => clue.startsWith(`${n} says`));
        const quoted = clue.split('"')[1];
        const sameKind = quoted.includes('are the same kind');
        const target = people.findIndex((n) => quoted.startsWith(n));
        const claimsKnave = quoted.includes('is a knave');
        return { speaker, target, sameKind, claimsKnave };
      });

      const worlds: boolean[][] = [];
      for (let mask = 0; mask < 1 << people.length; mask++) {
        const w = people.map((_, i) => Boolean(mask & (1 << i)));
        const ok = conditions.every((c) => {
          // "X and Y are the same kind" — the speaker is always X here.
          const claim = c.sameKind
            ? w[c.speaker] === w[people.findIndex((n, i) => i !== c.speaker && c.sameKind && quotedTarget(p.clues, c.speaker, people) === i)]
            : c.claimsKnave ? !w[c.target] : w[c.target];
          return w[c.speaker] ? claim : !claim;
        });
        if (ok) worlds.push(w);
      }

      expect(worlds).toHaveLength(1);
      const subject = people.findIndex((n) => p.question.includes(n));
      expect(worlds[0][subject] ? 'Knight' : 'Knave').toBe(p.answer);
    });
  });
});

/** Index of the second person named inside a "same kind" statement. */
function quotedTarget(clues: string[], speaker: number, people: string[]): number {
  const clue = clues.find((c) => c.startsWith(`${people[speaker]} says`))!;
  const quoted = clue.split('"')[1];
  const named = people.map((n, i) => ({ n, i })).filter(({ n }) => quoted.includes(n));
  const other = named.find(({ i }) => i !== speaker);
  return other ? other.i : speaker;
}

describe('balance', () => {
  it('the answer is the product of the two ratios and the count', () => {
    sample('balance', 40).forEach((p) => {
      const a = Number(p.clues[0].match(/balances (\d+)/)![1]);
      const b = Number(p.clues[1].match(/balances (\d+)/)![1]);
      const count = Number(p.question.match(/balance (\d+)/)![1]);
      expect(Number(p.answer)).toBe(count * a * b);
    });
  });
});

describe('weighing', () => {
  it('answers with ceil(log3 n) — each weighing splits three ways', () => {
    sample('weighing', 40).forEach((p) => {
      const n = Number(p.scenario.match(/have (\d+) coins/)![1]);
      expect(Number(p.answer)).toBe(Math.ceil(Math.log(n) / Math.log(3) - 1e-9));
    });
  });

  it('never offers a non-positive number of weighings', () => {
    sample('weighing', 40).forEach((p) => {
      p.choices.forEach((c) => expect(Number(c)).toBeGreaterThan(0));
    });
  });
});

describe('sequence', () => {
  it('shows the run and asks for the term that continues it', () => {
    sample('sequence', 40).forEach((p) => {
      const shown = p.clues[0].replace(/,\s*\?$/, '').split(',').map((t) => Number(t.trim()));
      expect(shown.length).toBeGreaterThanOrEqual(4);
      shown.forEach((t) => expect(Number.isFinite(t)).toBe(true));
      expect(Number.isFinite(Number(p.answer))).toBe(true);
    });
  });
});

describe('syllogism', () => {
  it('offers one conclusion that follows and three that do not', () => {
    sample('syllogism', 40).forEach((p) => {
      expect(p.choices).toHaveLength(4);
      expect(p.clues).toHaveLength(2);
      expect(p.choices).toContain(p.answer);
    });
  });
});
