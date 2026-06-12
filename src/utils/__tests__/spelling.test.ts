import { spellingEngine, BANK } from '../engines/spelling';
import type { Difficulty } from '../../types';

const DIFFS: Difficulty[] = ['beginner', 'easy', 'medium', 'hard'];

/** Levenshtein edit distance (a single transposition counts as 2). */
function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

describe('spelling bank integrity', () => {
  DIFFS.forEach((d) => {
    it(`${d}: every entry has the correct spelling + 3 distinct misspellings`, () => {
      BANK[d].forEach((e) => {
        const all = [e.correct, ...e.wrong];
        expect(all).toHaveLength(4);
        expect(new Set(all).size).toBe(4); // correct + 3 wrong, all distinct
        expect(e.wrong).not.toContain(e.correct); // no "misspelling" equals the right word
        expect(e.hint.length).toBeGreaterThan(0);
      });
    });

    it(`${d}: has plenty of words to avoid repetition`, () => {
      expect(BANK[d].length).toBeGreaterThanOrEqual(10);
      const corrects = BANK[d].map((e) => e.correct);
      expect(new Set(corrects).size).toBe(corrects.length); // no duplicate words
    });
  });

  it('hard tier: every misspelling is a near-miss (edit distance 1–2)', () => {
    BANK.hard.forEach((e) => {
      e.wrong.forEach((w) => {
        const dist = editDistance(e.correct, w);
        expect(dist).toBeGreaterThanOrEqual(1); // actually wrong
        expect(dist).toBeLessThanOrEqual(2);    // but only just — a tricky lookalike
      });
    });
  });
});

describe('spellingEngine', () => {
  it('serves four lookalike choices including the correct spelling', () => {
    DIFFS.forEach((d) => {
      const q = spellingEngine.generateOne(d);
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices).size).toBe(4);
      const answer = spellingEngine.correctAnswerLabel(q);
      expect(q.choices).toContain(answer);
      expect(spellingEngine.isCorrect(q, answer)).toBe(true);
      expect(spellingEngine.isCorrect(q, 'definitely-not-it')).toBe(false);
    });
  });

  it('is multiple-choice in the language domain', () => {
    expect(spellingEngine.meta.interaction).toBe('multiple-choice');
    expect(spellingEngine.meta.domain).toBe('language');
  });
});
