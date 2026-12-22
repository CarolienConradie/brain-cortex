import React, { useMemo, useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CognitiveDomain, RootStackParamList } from '../types';
import { Colors, FontSize, FontWeight } from '../constants/theme';
import { DOMAIN_ORDER } from '../constants/domains';
import { useProgressStore } from '../store/progressStore';
import { useEventLogStore } from '../store/eventLogStore';
import QuizIntro from './quiz/QuizIntro';
import QuizRunner from './quiz/QuizRunner';
import QuizSummary from './quiz/QuizSummary';
import {
  QuizAnswer,
  QuizDomainResult,
  buildQuiz,
  checkInEngines,
  quizSessions,
  resultsByDomain,
} from './quiz/fixedQuiz';

type Props = NativeStackScreenProps<RootStackParamList, 'Benchmark'>;

// Held constant so week-over-week is comparable: a fixed task per domain at a
// fixed difficulty, never adaptive, never mixed.
const DIFFICULTY = 'medium';
const QUESTIONS_PER_DOMAIN = 4;

/** Response time against the last check-in, in words. Lower is better. */
function compareSpeed(nowMs: number, priorMs: number | undefined): { text: string; color: string } {
  if (!priorMs || nowMs <= 0) return { text: 'first check-in', color: Colors.textMuted };
  const pct = ((priorMs - nowMs) / priorMs) * 100;
  if (pct >= 3) return { text: `▼ ${Math.round(pct)}% faster`, color: Colors.successText };
  if (pct <= -3) return { text: `▲ ${Math.round(-pct)}% slower`, color: Colors.errorText };
  return { text: '≈ about the same', color: Colors.textMuted };
}

export default function BenchmarkScreen({ navigation }: Props) {
  const markBenchmarkDone = useProgressStore((s) => s.markBenchmarkDone);
  const logManualSession = useEventLogStore((s) => s.logManualSession);

  const [items] = useState(() => buildQuiz(checkInEngines(), DIFFICULTY, QUESTIONS_PER_DOMAIN));
  const [phase, setPhase] = useState<'intro' | 'quiz' | 'summary'>('intro');
  const [results, setResults] = useState<QuizDomainResult[]>([]);

  // The last check-in's response time per domain. Read once, before this one
  // is logged and becomes the latest.
  const priorRtByDomain = useMemo(() => {
    const prior: Partial<Record<CognitiveDomain, number>> = {};
    useEventLogStore
      .getState()
      .sessions.filter((s) => s.source === 'benchmark')
      .sort((a, b) => a.completedAt.localeCompare(b.completedAt))
      .forEach((s) => { prior[s.domain] = s.avgResponseTimeMs; }); // latest wins
    return prior;
  }, []);

  const finish = (answers: QuizAnswer[], startedAtMs: number) => {
    quizSessions({ source: 'benchmark', difficulty: DIFFICULTY, startedAtMs, answers })
      .forEach(logManualSession);
    markBenchmarkDone();
    setResults(resultsByDomain(answers));
    setPhase('summary');
  };

  if (phase === 'intro') {
    return (
      <QuizIntro
        emoji="📋"
        title="Weekly check-in"
        body={
          `A short, fixed test: the same ${DOMAIN_ORDER.length} tasks at the same level every week. `
          + "Because it never changes, it's the cleanest way to see if you're truly getting faster "
          + 'over time. About 3 minutes.'
        }
        startLabel="Start check-in"
        onStart={() => setPhase('quiz')}
        skipLabel="Later"
        onSkip={() => navigation.goBack()}
      />
    );
  }

  if (phase === 'quiz') {
    return <QuizRunner items={items} difficulty={DIFFICULTY} onDone={finish} />;
  }

  return (
    <QuizSummary
      emoji="✅"
      title="Check-in complete"
      body="Your speed on the fixed test, by skill, compared with your last check-in."
      rows={results.map(({ domain, accuracy, avgResponseTimeMs }) => {
        const { text, color } = compareSpeed(avgResponseTimeMs, priorRtByDomain[domain]);
        return {
          domain,
          value: `${(avgResponseTimeMs / 1000).toFixed(1)}s`,
          detail: (
            <Text style={[styles.detail, { color }]}>
              {text} · {Math.round(accuracy * 100)}% correct
            </Text>
          ),
        };
      })}
      doneLabel="Done"
      onDone={() => navigation.goBack()}
    />
  );
}

const styles = StyleSheet.create({
  detail: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
});
