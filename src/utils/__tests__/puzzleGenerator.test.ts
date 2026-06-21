import {
  generateDailyPuzzle,
  getPuzzleType,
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
    expect(puzzle.choices.length).toBe(3);
    expect(puzzle.choices).toContain(puzzle.answer);
    expect(puzzle.scenario.length).toBeGreaterThan(0);
    expect(puzzle.question.length).toBeGreaterThan(0);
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
