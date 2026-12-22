import React, { useState } from 'react';
import type { CognitiveDomain } from '../../types';
import { useProgressStore } from '../../store/progressStore';
import { useEventLogStore } from '../../store/eventLogStore';
import { DOMAIN_META } from '../../constants/domains';
import ProgressBar from '../../components/ProgressBar';
import QuizIntro from '../quiz/QuizIntro';
import QuizRunner from '../quiz/QuizRunner';
import QuizSummary from '../quiz/QuizSummary';
import { QuizAnswer, buildQuiz, quizEngines, quizSessions, resultsByDomain } from '../quiz/fixedQuiz';

const DIFFICULTY = 'beginner';
const QUESTIONS_PER_EXERCISE = 2;

/** Map a domain accuracy (0–1) to an encouraging starting score (45–85). */
const baselineScore = (accuracy: number) => Math.round(45 + accuracy * 40);

/** First-run calibration: a starting score for every domain. */
export default function BaselineScreen() {
  const applyBaseline = useProgressStore((s) => s.applyBaseline);
  const logManualSession = useEventLogStore((s) => s.logManualSession);

  const [items] = useState(() => buildQuiz(quizEngines(), DIFFICULTY, QUESTIONS_PER_EXERCISE));
  const [phase, setPhase] = useState<'intro' | 'quiz' | 'summary'>('intro');
  const [scores, setScores] = useState<{ domain: CognitiveDomain; score: number }[]>([]);

  const finish = (answers: QuizAnswer[], startedAtMs: number) => {
    quizSessions({ source: 'baseline', difficulty: DIFFICULTY, startedAtMs, answers })
      .forEach(logManualSession);
    setScores(resultsByDomain(answers).map(({ domain, accuracy }) => ({
      domain, score: baselineScore(accuracy),
    })));
    setPhase('summary');
  };

  if (phase === 'intro') {
    const domainCount = new Set(items.map((i) => i.engine.meta.domain)).size;
    return (
      <QuizIntro
        emoji="🧠"
        title="Let's find your starting point"
        body={
          `A quick calibration across ${domainCount} skills, about 2 minutes. There's no pass or fail; `
          + 'just answer as best you can so we can track your progress from day one.'
        }
        startLabel="Begin calibration"
        onStart={() => setPhase('quiz')}
        skipLabel="Skip for now"
        onSkip={() => applyBaseline({})}
      />
    );
  }

  if (phase === 'quiz') {
    return <QuizRunner items={items} difficulty={DIFFICULTY} onDone={finish} />;
  }

  return (
    <QuizSummary
      emoji="🎯"
      title="Your starting point"
      body="These are your baseline scores. Train daily and watch them climb."
      rows={scores.map(({ domain, score }) => ({
        domain,
        value: String(score),
        unit: '/100',
        detail: (
          <ProgressBar progress={score / 100} color={DOMAIN_META[domain].color} height={8} animated />
        ),
      }))}
      doneLabel="Start training"
      onDone={() => applyBaseline(Object.fromEntries(scores.map((s) => [s.domain, s.score])))}
    />
  );
}
