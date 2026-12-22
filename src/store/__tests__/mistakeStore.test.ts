import { useMistakeStore, MistakeEntry } from '../mistakeStore';

const base: Omit<MistakeEntry, 'prompt' | 'consecutiveCorrect' | 'lastSeen'> = {
  exerciseType: 'analogies',
  difficulty: 'medium',
  displayText: 'cat is to kitten as dog is to …',
  correctAnswer: 'puppy',
  userAnswer: 'bone',
};

const record = (prompt: string, over: Partial<typeof base> = {}) =>
  useMistakeStore.getState().recordMistake({ ...base, ...over, prompt });

const entries = () => useMistakeStore.getState().mistakes;
const find = (prompt: string) => entries().find((m) => m.prompt === prompt);

describe('mistakeStore', () => {
  beforeEach(() => useMistakeStore.getState().clearAll());

  it('records a missed question with what was answered', () => {
    record('cat→kitten');
    expect(find('cat→kitten')).toMatchObject({
      correctAnswer: 'puppy',
      userAnswer: 'bone',
      consecutiveCorrect: 0,
    });
  });

  it('updates in place rather than duplicating a repeat miss', () => {
    record('cat→kitten');
    record('cat→kitten', { userAnswer: 'cub' });
    expect(entries()).toHaveLength(1);
    expect(find('cat→kitten')!.userAnswer).toBe('cub');
  });

  it('keeps the same question separate across exercises', () => {
    record('7 x 8');
    record('7 x 8', { exerciseType: 'times-tables' });
    expect(entries()).toHaveLength(2);
  });

  it('keeps every question that shares an instruction', () => {
    // Every times-table fact is asked as "What is". Keyed on that alone, each
    // new miss overwrote the one before it.
    record('What is', { exerciseType: 'times-tables', displayText: '7 × 8' });
    record('What is', { exerciseType: 'times-tables', displayText: '6 × 9' });
    expect(entries().map((m) => m.displayText)).toEqual(['7 × 8', '6 × 9']);

    useMistakeStore.getState().recordReview(entries()[0], true);
    expect(entries().map((m) => m.consecutiveCorrect)).toEqual([1, 0]);
  });

  it('graduates a question after three correct reviews', () => {
    record('cat→kitten');
    const review = () => useMistakeStore.getState().recordReview(find('cat→kitten')!, true);

    review();
    expect(find('cat→kitten')!.consecutiveCorrect).toBe(1);
    review();
    expect(find('cat→kitten')!.consecutiveCorrect).toBe(2);
    review();
    expect(find('cat→kitten')).toBeUndefined();
  });

  it('sends a graduating question back to the start if it is missed again', () => {
    record('cat→kitten');
    useMistakeStore.getState().recordReview(find('cat→kitten')!, true);
    useMistakeStore.getState().recordReview(find('cat→kitten')!, true);
    record('cat→kitten');
    expect(find('cat→kitten')!.consecutiveCorrect).toBe(0);
  });

  it('wants the three in a row: a missed review starts the count over', () => {
    record('cat→kitten');
    [true, true, false, true].forEach((knewIt) =>
      useMistakeStore.getState().recordReview(find('cat→kitten')!, knewIt));
    expect(find('cat→kitten')!.consecutiveCorrect).toBe(1);
  });

  it('ignores a review for a question it has no record of', () => {
    expect(() =>
      useMistakeStore.getState().recordReview({ ...base, prompt: 'never seen' }, true),
    ).not.toThrow();
    expect(entries()).toHaveLength(0);
  });

  it('keeps mistakes from different exercises and difficulties side by side', () => {
    record('a');
    record('b', { difficulty: 'hard' });
    record('c', { exerciseType: 'pattern' });
    expect(entries()).toHaveLength(3);
  });
});

describe('mistakeStore: cloud merge', () => {
  beforeEach(() => useMistakeStore.getState().clearAll());

  const entry = (prompt: string, lastSeen: string, userAnswer: string): MistakeEntry => ({
    ...base, prompt, lastSeen, userAnswer, consecutiveCorrect: 0,
  });

  it('keeps questions that exist on only one device', () => {
    record('local-only');
    useMistakeStore.getState().hydrateFromCloud([entry('cloud-only', '2026-08-02T00:00:00Z', 'x')]);
    expect(entries().map((m) => m.prompt).sort()).toEqual(['cloud-only', 'local-only']);
  });

  it('prefers the fresher record for a shared question', () => {
    record('shared', { userAnswer: 'stale' });
    useMistakeStore.getState().hydrateFromCloud([
      entry('shared', '2099-01-01T00:00:00Z', 'fresher'),
    ]);
    expect(entries()).toHaveLength(1);
    expect(find('shared')!.userAnswer).toBe('fresher');
  });

  it('does not let an old cloud record undo a local correction', () => {
    record('shared', { userAnswer: 'current' });
    useMistakeStore.getState().hydrateFromCloud([
      entry('shared', '2000-01-01T00:00:00Z', 'ancient'),
    ]);
    expect(find('shared')!.userAnswer).toBe('current');
  });
});
