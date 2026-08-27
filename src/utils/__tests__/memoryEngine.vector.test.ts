import { memoryEngine } from '../engines/memory';
import { DifficultyVector } from '../engines/levelSpec';

describe('memoryEngine — back-compat (no vector)', () => {
  it('parTimeMs and studyDurationMs fall back to legacy values', () => {
    expect(memoryEngine.parTimeMs('medium')).toBe(18_000);
    expect(memoryEngine.studyDurationMs?.('hard')).toBe(6_500);
  });

  it('generates a forward-recall sequence from the fruit pool by default', () => {
    const q = memoryEngine.generateOne('easy');
    const seq = q.payload?.sequence as string[];
    expect(seq).toHaveLength(3); // easy = 3
    expect(q.payload?.recall).toBe('forward');
    // Default pool is fruits — every sequence symbol should be an emoji.
    seq.forEach((s) => expect(s.length).toBeGreaterThan(0));
  });
});

describe('memoryEngine — vector overrides', () => {
  it('uses vector itemCount / distractorCount / studyMs / parTimeMs', () => {
    const v: DifficultyVector = {
      itemCount: 5,
      distractorCount: 2,
      studyMs: 2_500,
      parTimeMs: 21_000,
    };
    expect(memoryEngine.parTimeMs('beginner', v)).toBe(21_000);
    expect(memoryEngine.studyDurationMs?.('beginner', v)).toBe(2_500);

    const q = memoryEngine.generateOne('beginner', v);
    expect((q.payload?.sequence as string[]).length).toBe(5);
    // tiles = sequence + distractors, drawn from the same pool, all unique.
    expect((q.choices ?? []).length).toBe(7);
  });

  it('honours backward recall', () => {
    const v: DifficultyVector = { itemCount: 4, custom: { recall: 'backward' } };
    const q = memoryEngine.generateOne('beginner', v);
    expect(q.payload?.recall).toBe('backward');
    expect(q.displayText).toMatch(/REVERSE/i);

    const sequence = q.payload?.sequence as string[];
    const reversed = [...sequence].reverse().join(',');
    expect(memoryEngine.isCorrect(q, reversed)).toBe(true);
    // Forward order should now be marked wrong.
    expect(memoryEngine.isCorrect(q, sequence.join(','))).toBe(false);
    expect(memoryEngine.correctAnswerLabel(q)).toBe(reversed.split(',').join(' '));
  });

  it('forward recall still scores forward order correct', () => {
    const v: DifficultyVector = { itemCount: 3, custom: { recall: 'forward' } };
    const q = memoryEngine.generateOne('beginner', v);
    const sequence = q.payload?.sequence as string[];
    expect(memoryEngine.isCorrect(q, sequence.join(','))).toBe(true);
  });

  it('draws symbols from the requested pool (abstraction)', () => {
    const v: DifficultyVector = { itemCount: 4, custom: { pool: 'shapes' } };
    const SHAPES = new Set(['▲', '■', '●', '★', '✚', '◆', '⬢', '▬', '➤', '♥', '♠', '♣']);
    for (let i = 0; i < 5; i++) {
      const q = memoryEngine.generateOne('beginner', v);
      (q.choices ?? []).forEach((c) => expect(SHAPES.has(c)).toBe(true));
    }
  });

  it('shape glyphs are all visually distinct — no near-identical pairs', () => {
    // Regression guard for the old pool, which paired ◆/◇, ⬢/⬟, ▲/▽/◢ and ●/◐.
    // Those made the exercise a discrimination test rather than a memory test.
    const v: DifficultyVector = { itemCount: 12, distractorCount: 0, custom: { pool: 'shapes' } };
    const q = memoryEngine.generateOne('beginner', v);
    const pool = q.choices ?? [];
    const CONFUSABLE = ['◇', '⬟', '▽', '◢', '◐'];
    CONFUSABLE.forEach((glyph) => expect(pool).not.toContain(glyph));
  });

  it('emits a colour per shape only when the level opts in', () => {
    const mono = memoryEngine.generateOne('beginner', {
      itemCount: 4,
      custom: { pool: 'shapes' },
    } as DifficultyVector);
    expect(mono.payload?.symbolColors).toBeUndefined();

    const colored = memoryEngine.generateOne('beginner', {
      itemCount: 4,
      distractorCount: 2,
      custom: { pool: 'shapes', colorCoded: true },
    } as DifficultyVector);
    const colors = colored.payload?.symbolColors as Record<string, string>;
    // Every tile on screen gets a colour, and no two share one.
    (colored.choices ?? []).forEach((c) => expect(colors[c]).toMatch(/^#[0-9A-Fa-f]{6}$/));
    const used = (colored.choices ?? []).map((c) => colors[c]);
    expect(new Set(used).size).toBe(used.length);
  });

  it('caps the sequence length at the pool size for digits', () => {
    // digits pool has 10 entries; requesting 20 must not crash and stays ≤ 10.
    const v: DifficultyVector = { itemCount: 20, distractorCount: 0, custom: { pool: 'digits' } };
    const q = memoryEngine.generateOne('beginner', v);
    expect((q.payload?.sequence as string[]).length).toBeLessThanOrEqual(10);
  });

  it('partial vector falls back per-field to legacy defaults', () => {
    // Only parTimeMs overridden — length/distractors should still be from `hard`.
    const v: DifficultyVector = { parTimeMs: 99_999 };
    expect(memoryEngine.parTimeMs('hard', v)).toBe(99_999);
    const q = memoryEngine.generateOne('hard', v);
    expect((q.payload?.sequence as string[]).length).toBe(5); // hard length
  });
});
