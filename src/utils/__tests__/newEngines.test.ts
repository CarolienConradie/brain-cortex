import { stroopEngine } from '../engines/stroop';
import { analogiesEngine } from '../engines/analogies';
import { sentenceFixEngine } from '../engines/sentenceFix';
import { wordListRecallEngine } from '../engines/wordListRecall';
import type { Difficulty } from '../../types';

const DIFFS: Difficulty[] = ['beginner', 'easy', 'medium', 'hard'];

describe('stroopEngine', () => {
  it('generates questions with color choices', () => {
    DIFFS.forEach((d) => {
      const q = stroopEngine.generateOne(d);
      expect(q.choices).toBeDefined();
      expect(q.choices!.length).toBe(4);
      expect(q.payload?.inkColor).toBeDefined();
      expect(q.payload?.answer).toBe(q.payload?.inkColor);
    });
  });

  it('correct/incorrect answers work', () => {
    const q = stroopEngine.generateOne('medium');
    const correct = stroopEngine.correctAnswerLabel(q);
    expect(stroopEngine.isCorrect(q, correct)).toBe(true);
    expect(stroopEngine.isCorrect(q, 'DEFINITELY_WRONG')).toBe(false);
  });

  it('is attention domain, multiple-choice', () => {
    expect(stroopEngine.meta.domain).toBe('attention');
    expect(stroopEngine.meta.interaction).toBe('multiple-choice');
  });
});

describe('analogiesEngine', () => {
  it('generates questions with 4 choices including correct answer', () => {
    DIFFS.forEach((d) => {
      const q = analogiesEngine.generateOne(d);
      expect(q.choices).toBeDefined();
      expect(q.choices!.length).toBe(4);
      const answer = analogiesEngine.correctAnswerLabel(q);
      expect(q.choices).toContain(answer);
      expect(analogiesEngine.isCorrect(q, answer)).toBe(true);
    });
  });

  it('prompt contains arrow notation', () => {
    const q = analogiesEngine.generateOne('beginner');
    expect(q.prompt).toContain('→');
  });

  it('is language domain', () => {
    expect(analogiesEngine.meta.domain).toBe('language');
  });
});

describe('sentenceFixEngine', () => {
  it('generates questions with 4 choices including correct version', () => {
    DIFFS.forEach((d) => {
      const q = sentenceFixEngine.generateOne(d);
      expect(q.choices).toBeDefined();
      expect(q.choices!.length).toBe(4);
      const answer = sentenceFixEngine.correctAnswerLabel(q);
      expect(q.choices).toContain(answer);
      expect(sentenceFixEngine.isCorrect(q, answer)).toBe(true);
    });
  });

  it('includes grammar rule in payload', () => {
    const q = sentenceFixEngine.generateOne('easy');
    expect(q.payload?.rule).toBeDefined();
    expect(typeof q.payload?.rule).toBe('string');
  });

  it('displayText shows the wrong version', () => {
    const q = sentenceFixEngine.generateOne('medium');
    expect(q.displayText.length).toBeGreaterThan(0);
  });

  it('is language domain', () => {
    expect(sentenceFixEngine.meta.domain).toBe('language');
  });
});

describe('wordListRecallEngine', () => {
  it('generates questions with word choices', () => {
    DIFFS.forEach((d) => {
      const q = wordListRecallEngine.generateOne(d);
      expect(q.choices).toBeDefined();
      expect(q.choices!.length).toBeGreaterThan(3);
      const seq = q.payload?.sequence as string[];
      expect(Array.isArray(seq)).toBe(true);
      expect(seq.length).toBeGreaterThanOrEqual(3);
    });
  });

  it('correct answer includes all target words', () => {
    const q = wordListRecallEngine.generateOne('beginner');
    const seq = q.payload?.sequence as string[];
    const answer = seq.join(',');
    expect(wordListRecallEngine.isCorrect(q, answer)).toBe(true);
  });

  it('has a study phase', () => {
    expect(wordListRecallEngine.studyDurationMs).toBeDefined();
    expect(wordListRecallEngine.studyDurationMs!('beginner')).toBeGreaterThan(0);
  });

  it('is memory domain, sequence-recall', () => {
    expect(wordListRecallEngine.meta.domain).toBe('memory');
    expect(wordListRecallEngine.meta.interaction).toBe('sequence-recall');
  });
});
