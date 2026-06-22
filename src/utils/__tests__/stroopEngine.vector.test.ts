import { stroopEngine } from '../engines/stroop';
import { stroopProgression } from '../engines/levels/stroop.levels';
import { DifficultyVector, validateProgression } from '../engines/levelSpec';
import { getProgression } from '../engines/progressions';

const COLORS = ['RED', 'BLUE', 'GREEN', 'YELLOW', 'PURPLE', 'ORANGE'];

describe('stroopEngine — back-compat (no vector)', () => {
  it('parTimeMs falls back to legacy table', () => {
    expect(stroopEngine.parTimeMs('beginner')).toBe(8_000);
    expect(stroopEngine.parTimeMs('hard')).toBe(4_000);
  });

  it('asks for the ink colour by default and includes it in the choices', () => {
    const q = stroopEngine.generateOne('beginner');
    expect(q.prompt).toMatch(/COLOR/);
    expect(q.payload?.mode).toBe('color');
    expect(q.payload?.answer).toBe(q.payload?.inkColor);
    expect((q.choices ?? []).includes(String(q.payload?.answer))).toBe(true);
  });
});

describe('stroopEngine — vector overrides', () => {
  it('parTimeMs overrides legacy when supplied', () => {
    expect(stroopEngine.parTimeMs('hard', { parTimeMs: 1234 })).toBe(1234);
  });

  it('restricts the colour pool to the requested size', () => {
    const v: DifficultyVector = { custom: { colorCount: 3 } };
    const allowed = new Set(['RED', 'BLUE', 'GREEN']);
    for (let i = 0; i < 20; i++) {
      const q = stroopEngine.generateOne('beginner', v);
      const ink = String(q.payload?.inkColor);
      const word = String(q.payload?.wordText);
      expect(allowed.has(ink)).toBe(true);
      expect(allowed.has(word)).toBe(true);
    }
  });

  it('honours congruentRatio = 0 — word never matches ink', () => {
    const v: DifficultyVector = { custom: { congruentRatio: 0 } };
    for (let i = 0; i < 30; i++) {
      const q = stroopEngine.generateOne('beginner', v);
      expect(q.payload?.inkColor).not.toBe(q.payload?.wordText);
    }
  });

  it('honours congruentRatio = 1 — word always matches ink', () => {
    const v: DifficultyVector = { custom: { congruentRatio: 1 } };
    for (let i = 0; i < 30; i++) {
      const q = stroopEngine.generateOne('beginner', v);
      expect(q.payload?.inkColor).toBe(q.payload?.wordText);
    }
  });

  it("mode 'word' (anti-Stroop) asks for the WORD and answer is the word text", () => {
    const v: DifficultyVector = { custom: { mode: 'word', congruentRatio: 0 } };
    for (let i = 0; i < 10; i++) {
      const q = stroopEngine.generateOne('beginner', v);
      expect(q.prompt).toMatch(/WORD/);
      expect(q.payload?.mode).toBe('word');
      expect(q.payload?.answer).toBe(q.payload?.wordText);
      expect((q.choices ?? []).includes(String(q.payload?.answer))).toBe(true);
    }
  });

  it("mode 'mixed' switches per question; answer matches the chosen mode", () => {
    const v: DifficultyVector = { custom: { mode: 'mixed', congruentRatio: 0 } };
    const modesSeen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const q = stroopEngine.generateOne('beginner', v);
      const m = String(q.payload?.mode);
      modesSeen.add(m);
      const expected = m === 'color' ? q.payload?.inkColor : q.payload?.wordText;
      expect(q.payload?.answer).toBe(expected);
    }
    // With 50 draws and a 50/50 split this is overwhelmingly likely true.
    expect(modesSeen.has('color')).toBe(true);
    expect(modesSeen.has('word')).toBe(true);
  });

  it('invalid mode falls back to color', () => {
    const q = stroopEngine.generateOne('beginner', { custom: { mode: 'nonsense' as any } });
    expect(q.payload?.mode).toBe('color');
    expect(q.payload?.answer).toBe(q.payload?.inkColor);
  });

  it('clamps colorCount into the allowed range', () => {
    const wild: DifficultyVector = { custom: { colorCount: 99 } };
    for (let i = 0; i < 10; i++) {
      const q = stroopEngine.generateOne('beginner', wild);
      expect(COLORS).toContain(String(q.payload?.inkColor));
    }
  });
});

describe('stroop progression', () => {
  it('is a valid progression', () => {
    expect(validateProgression(stroopProgression)).toEqual([]);
  });

  it('is auto-registered (replaces the previous scaffold entry)', () => {
    expect(getProgression('stroop')).toBe(stroopProgression);
  });

  it('lowers the congruent ratio across the ladder', () => {
    const ratios = stroopProgression.levels.map((l) => l.vector.custom?.congruentRatio as number);
    for (let i = 1; i < ratios.length; i++) {
      expect(ratios[i]).toBeLessThanOrEqual(ratios[i - 1]);
    }
    // Top of the ladder is fully incongruent.
    expect(ratios[ratios.length - 1]).toBe(0);
  });

  it('flips to anti-Stroop / mixed mode in the upper levels', () => {
    const modes = stroopProgression.levels.map((l) => l.vector.custom?.mode);
    expect(modes.includes('word')).toBe(true);
    expect(modes.includes('mixed')).toBe(true);
  });

  it('marks the last level as a boss', () => {
    const top = stroopProgression.levels[stroopProgression.levels.length - 1];
    expect(top.isBoss).toBe(true);
  });
});
