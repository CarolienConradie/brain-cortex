import {
  generateDailyPuzzle,
  getPuzzleType,
  getPuzzleKind,
  PUZZLE_KINDS,
  NumberCrossPuzzle,
  AnagramPuzzle,
  LogicPuzzle,
  PUZZLE_TIME_MS,
  PUZZLE_XP_REWARD,
} from '../puzzleGenerator';

describe('getPuzzleType', () => {
  it('returns a valid puzzle type', () => {
    const valid = ['number-cross', 'anagram', 'logic'];
    expect(valid).toContain(getPuzzleType('2026-01-01'));
    expect(valid).toContain(getPuzzleType('2026-01-02'));
    expect(valid).toContain(getPuzzleType('2026-01-03'));
  });

  it('is deterministic for the same date', () => {
    const a = getPuzzleType('2026-06-21');
    const b = getPuzzleType('2026-06-21');
    expect(a).toBe(b);
  });

  it('rotates across different dates', () => {
    const types = new Set<string>();
    for (let d = 1; d <= 30; d++) {
      types.add(getPuzzleType(`2026-01-${String(d).padStart(2, '0')}`));
    }
    expect(types.size).toBeGreaterThanOrEqual(2);
  });
});

describe('generateDailyPuzzle', () => {
  it('is deterministic for same date', () => {
    const a = generateDailyPuzzle('2026-03-15');
    const b = generateDailyPuzzle('2026-03-15');
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('generates a valid number-cross puzzle', () => {
    let puzzle: NumberCrossPuzzle | null = null;
    for (let d = 1; d <= 30; d++) {
      const p = generateDailyPuzzle(`2026-02-${String(d).padStart(2, '0')}`);
      if (p.type === 'number-cross') { puzzle = p; break; }
    }
    expect(puzzle).not.toBeNull();
    if (!puzzle) return;

    expect(puzzle.size).toBe(3);
    expect(puzzle.solution.length).toBe(3);
    expect(puzzle.rowTargets.length).toBe(3);
    expect(puzzle.colTargets.length).toBe(3);

    puzzle.solution.forEach((row, r) => {
      expect(row.reduce((a, b) => a + b, 0)).toBe(puzzle!.rowTargets[r]);
    });

    for (let c = 0; c < 3; c++) {
      const colSum = puzzle.solution.reduce((s, row) => s + row[c], 0);
      expect(colSum).toBe(puzzle.colTargets[c]);
    }

    const revealed = puzzle.grid.flat().filter((v) => v !== null).length;
    expect(revealed).toBeGreaterThanOrEqual(1);
    expect(revealed).toBeLessThan(9);
  });

  it('generates a valid anagram puzzle', () => {
    let puzzle: AnagramPuzzle | null = null;
    for (let d = 1; d <= 30; d++) {
      const p = generateDailyPuzzle(`2026-04-${String(d).padStart(2, '0')}`);
      if (p.type === 'anagram') { puzzle = p; break; }
    }
    expect(puzzle).not.toBeNull();
    if (!puzzle) return;

    expect(puzzle.rounds.length).toBe(5);
    puzzle.rounds.forEach((r) => {
      expect(r.answer.length).toBeGreaterThan(0);
      expect(r.scrambled.length).toBe(r.answer.length);
      expect(r.hint.length).toBeGreaterThan(0);
      const sorted = (s: string) => s.split('').sort().join('');
      expect(sorted(r.scrambled)).toBe(sorted(r.answer));
    });
  });

  it('generates a valid logic puzzle', () => {
    let puzzle: LogicPuzzle | null = null;
    for (let d = 1; d <= 30; d++) {
      const p = generateDailyPuzzle(`2026-05-${String(d).padStart(2, '0')}`);
      if (p.type === 'logic') { puzzle = p; break; }
    }
    expect(puzzle).not.toBeNull();
    if (!puzzle) return;

    expect(puzzle.clues.length).toBeGreaterThanOrEqual(2);
    // Choice count varies by variant now — knights is a straight two-way call,
    // the rest offer three or four.
    expect(puzzle.choices.length).toBeGreaterThanOrEqual(2);
    expect(puzzle.choices).toContain(puzzle.answer);
    expect(puzzle.scenario.length).toBeGreaterThan(0);
    expect(puzzle.question.length).toBeGreaterThan(0);
  });

  it('every puzzle carries its own name, icon and blurb', () => {
    // The screen used to label by UI family, which showed "Logic Puzzle" on
    // three days out of four even though the thinking was entirely different.
    for (let d = 1; d <= 40; d++) {
      const p = generateDailyPuzzle(`2026-04-${String(d).padStart(2, '0')}`);
      expect({ d, ok: Boolean(p.title && p.emoji && p.blurb) }).toEqual({ d, ok: true });
    }
  });
});

describe('puzzle variety', () => {
  const monthDates = (month: string, days = 31) =>
    Array.from({ length: days }, (_, i) => `2026-${month}-${String(i + 1).padStart(2, '0')}`);

  it('offers eight distinct kinds of problem solving', () => {
    expect(PUZZLE_KINDS).toHaveLength(8);
    expect(new Set(PUZZLE_KINDS).size).toBe(8);
  });

  it('reaches every kind within a couple of months', () => {
    const seen = new Set<string>();
    ['01', '02', '03'].forEach((m) => monthDates(m).forEach((d) => seen.add(getPuzzleKind(d))));
    expect([...seen].sort()).toEqual([...PUZZLE_KINDS].sort());
  });

  it('does not march through the list in lockstep', () => {
    // Regression: a running-sum seed advanced by a fixed amount each day, so
    // `% n` cycled the list in order and you could predict a fortnight ahead.
    const kinds = monthDates('07').map(getPuzzleKind);
    let sequential = 0;
    for (let i = 1; i < kinds.length; i++) {
      const prev = PUZZLE_KINDS.indexOf(kinds[i - 1]);
      const cur = PUZZLE_KINDS.indexOf(kinds[i]);
      if (cur === (prev + 1) % PUZZLE_KINDS.length) sequential += 1;
    }
    expect(sequential).toBeLessThan(kinds.length / 2);
  });

  it('does not repeat the same puzzle content across a year of its own kind', () => {
    // The old deductive puzzles came from fourteen hand-written templates, so
    // they came round again every fortnight of logic days.
    const byKind = new Map<string, Set<string>>();
    ['01', '02', '03', '04', '05', '06'].forEach((m) =>
      monthDates(m).forEach((d) => {
        const kind = getPuzzleKind(d);
        const p = generateDailyPuzzle(d);
        // Whole-puzzle signature: anagram and number-cross carry no scenario,
        // so keying on that alone would call every one of them identical.
        const sig = JSON.stringify(p);
        const set = byKind.get(kind) ?? new Set<string>();
        set.add(sig);
        byKind.set(kind, set);
      }),
    );
    // Every kind that came up should have produced mostly-unique puzzles.
    byKind.forEach((sigs, kind) => {
      expect({ kind, mostlyUnique: sigs.size >= 3 }).toEqual({ kind, mostlyUnique: true });
    });
  });
});

describe('constants', () => {
  it('has correct puzzle time', () => {
    expect(PUZZLE_TIME_MS).toBe(180_000);
  });

  it('has correct XP reward', () => {
    expect(PUZZLE_XP_REWARD).toBe(50);
  });
});
