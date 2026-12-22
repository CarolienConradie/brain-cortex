import {
  QUIZ_INTERACTIONS,
  QuizAnswer,
  buildQuiz,
  checkInEngines,
  quizEngines,
  quizSessions,
  resultsByDomain,
} from '../fixedQuiz';
import { viewQuestion } from '../../exercises/questionView';
import { getEngine } from '../../../utils/engines';
import { DOMAIN_ORDER } from '../../../constants/domains';

describe('which exercises a quiz asks', () => {
  it('covers every domain, or a player gets no starting score for it', () => {
    const covered = new Set(quizEngines().map((e) => e.meta.domain));
    expect(DOMAIN_ORDER.filter((d) => !covered.has(d))).toEqual([]);
  });

  it('asks the check-in one exercise per domain, the same ones every week', () => {
    expect(checkInEngines().map((e) => e.meta.domain)).toEqual(DOMAIN_ORDER);
    expect(checkInEngines()).toEqual(checkInEngines());
  });

  it('keeps the baseline short enough to finish', () => {
    // Two questions each. Every exercise added lengthens the very first thing
    // a new player does, so this is worth noticing when it grows.
    expect(quizEngines().length).toBeLessThanOrEqual(8);
  });
});

describe('every question a quiz can ask', () => {
  // Enough of each to see every format an exercise mixes in.
  const questions = (['beginner', 'medium'] as const)
    .flatMap((difficulty) => buildQuiz([...quizEngines(), ...checkInEngines()], difficulty, 80));

  it('is one the quiz screen can draw and the player can answer', () => {
    // Wide Vision could be neither, so the check-in stopped dead on its ninth
    // question. Mental Math's "Which is bigger?" was given a number pad.
    questions.forEach(({ engine, question }) => {
      const { interaction, body } = viewQuestion(engine, question);
      const label = `${engine.meta.type}: ${interaction}`;
      expect({ label, drawable: QUIZ_INTERACTIONS.includes(interaction) }).toEqual({ label, drawable: true });
      expect({ label, visible: body.length > 0 }).toEqual({ label, visible: true });

      const answer = engine.correctAnswerLabel(question);
      if (interaction === 'multiple-choice') expect(question.choices).toContain(answer);
      if (interaction === 'numeric-input') expect(answer).toMatch(/^\d{1,5}$/);
      if (interaction === 'sequence-recall') {
        expect(question.choices).toEqual(expect.arrayContaining(question.payload!.sequence as string[]));
      }
    });
  });
});

describe('what a quiz records', () => {
  const answers: QuizAnswer[] = buildQuiz(checkInEngines(), 'medium', 2).map((item, i) => ({
    ...item,
    rawAnswer: 'x',
    isCorrect: item.engine.meta.domain !== 'attention' || i % 2 === 0,
    responseTimeMs: 1_000 + i * 100,
  }));

  it('scores each domain on its own questions', () => {
    const results = resultsByDomain(answers);
    expect(results.map((r) => r.domain)).toEqual(DOMAIN_ORDER);
    expect(results.find((r) => r.domain === 'attention')!.accuracy).toBe(0.5);
    expect(results.find((r) => r.domain === 'speed')).toMatchObject({
      accuracy: 1, avgResponseTimeMs: 1_050,
    });
  });

  it('logs one session per exercise, each question by its own text', () => {
    const sessions = quizSessions({
      source: 'benchmark', difficulty: 'medium', startedAtMs: 5_000, answers,
    });
    expect(sessions.map((s) => s.exerciseType)).toEqual(checkInEngines().map((e) => e.meta.type));
    sessions.forEach((s) => {
      expect(s).toMatchObject({ source: 'benchmark', startedAtMs: 5_000, startDifficulty: 'medium' });
      expect(s.questions.map((q) => q.index)).toEqual([0, 1]);
      s.questions.forEach((q) => expect(q.parTimeMs).toBeGreaterThan(0));
    });
    const speed = sessions[0].questions.map((q) => q.prompt);
    const asked = answers.slice(0, 2).map((a) => a.question.displayText);
    speed.forEach((prompt, i) => expect(prompt).toContain(asked[i]));
  });

  it('gives the untimed baseline no par time', () => {
    const [session] = quizSessions({
      source: 'baseline', difficulty: 'beginner', startedAtMs: 0, answers,
    });
    session.questions.forEach((q) => expect(q.parTimeMs).toBe(0));
  });
});

describe('viewQuestion', () => {
  const view = (type: Parameters<typeof getEngine>[0], over: object) =>
    viewQuestion(getEngine(type), { id: 'q', displayText: '', ...over });

  it('asks a bare sum as one, and leaves a word problem as a sentence', () => {
    expect(view('mental-math', { displayText: '5 + 4' }).body).toBe('5 + 4 = ?');
    const story = 'You have 6 cookies and find 1 more.';
    expect(view('mental-math', { displayText: story }).body).toBe(story);
  });

  it('draws Stroop in its ink, or there is nothing to name', () => {
    const stroop = getEngine('stroop').generateOne('medium');
    expect(viewQuestion(getEngine('stroop'), stroop).bodyStyle.color).toMatch(/^#/);
  });

  it('lets a question override how its exercise is usually answered', () => {
    expect(view('mental-math', { interaction: 'multiple-choice' }).interaction).toBe('multiple-choice');
  });

  it('shrinks long questions to fit', () => {
    const size = (n: number) => view('analogies', { displayText: 'x'.repeat(n) }).bodyStyle.fontSize!;
    expect(size(8)).toBeGreaterThan(size(30));
    expect(size(30)).toBeGreaterThan(size(70));
  });
});
