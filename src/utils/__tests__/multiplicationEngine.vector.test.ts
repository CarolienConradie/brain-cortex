import { multiplicationEngine } from '../engines/multiplication';
import { DifficultyVector } from '../engines/levelSpec';
import { MultiplicationQuestion } from '../../types';
import { PAR_TIMES_MS } from '../scoringEngine';

describe('multiplicationEngine — back-compat (no vector)', () => {
  it('parTimeMs falls back to the Difficulty table when no vector is passed', () => {
    expect(multiplicationEngine.parTimeMs('medium')).toBe(PAR_TIMES_MS.medium);
    expect(multiplicationEngine.parTimeMs('hard')).toBe(PAR_TIMES_MS.hard);
  });

  it('generates operands inside the legacy easy range when no vector is passed', () => {
    // easy → aMin 2, aMax 5, bMin 2, bMax 10
    for (let i = 0; i < 30; i++) {
      const q = multiplicationEngine.generateOne('easy') as MultiplicationQuestion;
      expect(q.a).toBeGreaterThanOrEqual(2);
      expect(q.a).toBeLessThanOrEqual(5);
      expect(q.b).toBeGreaterThanOrEqual(2);
      expect(q.b).toBeLessThanOrEqual(10);
    }
  });
});

describe('multiplicationEngine — vector overrides', () => {
  it('parTimeMs uses vector.parTimeMs when present', () => {
    const v: DifficultyVector = { parTimeMs: 4_321 };
    expect(multiplicationEngine.parTimeMs('hard', v)).toBe(4_321);
    // Falls back when omitted.
    expect(multiplicationEngine.parTimeMs('hard', {})).toBe(PAR_TIMES_MS.hard);
  });

  it('generates within the vector-supplied operand range', () => {
    const v: DifficultyVector = {
      custom: {
        aRange: { min: 10, max: 12 },
        bRange: { min: 11, max: 13 },
      },
    };
    for (let i = 0; i < 30; i++) {
      const q = multiplicationEngine.generateOne('beginner', v) as MultiplicationQuestion;
      expect(q.a).toBeGreaterThanOrEqual(10);
      expect(q.a).toBeLessThanOrEqual(12);
      expect(q.b).toBeGreaterThanOrEqual(11);
      expect(q.b).toBeLessThanOrEqual(13);
    }
  });

  it('vector range overrides the legacy difficulty range', () => {
    // Beginner normally caps a at 3 — the vector should win and let a reach 9.
    const v: DifficultyVector = {
      custom: { aRange: { min: 9, max: 9 }, bRange: { min: 9, max: 9 } },
    };
    const qs = multiplicationEngine.generate('beginner', 5, v) as MultiplicationQuestion[];
    expect(qs).toHaveLength(5);
    qs.forEach((q) => {
      expect(q.a).toBe(9);
      expect(q.b).toBe(9);
      expect(q.answer).toBe(81);
    });
  });

  it('partial vector custom merges with the legacy range', () => {
    // Only the a-range is overridden; b should still come from beginner range.
    const v: DifficultyVector = { custom: { aRange: { min: 11, max: 11 } } };
    for (let i = 0; i < 20; i++) {
      const q = multiplicationEngine.generateOne('beginner', v) as MultiplicationQuestion;
      expect(q.a).toBe(11);
      // beginner b ∈ [2, 5]
      expect(q.b).toBeGreaterThanOrEqual(2);
      expect(q.b).toBeLessThanOrEqual(5);
    }
  });

  it('vector with no custom field reads the legacy range', () => {
    const v: DifficultyVector = { parTimeMs: 5000 };
    for (let i = 0; i < 20; i++) {
      const q = multiplicationEngine.generateOne('beginner', v) as MultiplicationQuestion;
      // beginner range
      expect(q.a).toBeGreaterThanOrEqual(2);
      expect(q.a).toBeLessThanOrEqual(3);
    }
  });
});
