import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  CognitiveDomain,
  ExerciseQuestion,
  ExerciseType,
  InteractionKind,
  RootStackParamList,
} from '../types';
import { Colors, DomainText, FontSize, FontWeight, Spacing, Radius, Shadow } from '../constants/theme';
import { getEngineForDomain, ExerciseEngine } from '../utils/engines';
import { DOMAIN_META, DOMAIN_ORDER } from '../constants/domains';
import { useProgressStore } from '../store/progressStore';
import { useEventLogStore, QuestionLog } from '../store/eventLogStore';
import PrimaryButton from '../components/PrimaryButton';
import ProgressBar from '../components/ProgressBar';
import ChoiceAnswer from './exercises/interactions/ChoiceAnswer';
import SequenceTiles from './exercises/interactions/SequenceTiles';

type Props = NativeStackScreenProps<RootStackParamList, 'Benchmark'>;
type Phase = 'intro' | 'quiz' | 'summary';
type SubPhase = 'study' | 'answer';

// Held constant so week-over-week is comparable: a fixed task per domain at a
// fixed difficulty, never adaptive, never mixed.
const QUESTIONS_PER_DOMAIN = 4;
const FIXED_DIFFICULTY = 'medium' as const;

interface DomainSummary {
  domain: CognitiveDomain;
  accuracy: number;
  avgRtMs: number;
  priorRtMs: number | null;
}

export default function BenchmarkScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const markBenchmarkDone = useProgressStore((s) => s.markBenchmarkDone);
  const logManualSession = useEventLogStore((s) => s.logManualSession);

  // The fixed battery: the representative game in each domain, at fixed difficulty.
  const script = useMemo(() => {
    const items: { engine: ExerciseEngine; question: ExerciseQuestion }[] = [];
    DOMAIN_ORDER.forEach((d) => {
      const engine = getEngineForDomain(d);
      if (!engine) return;
      engine.generate(FIXED_DIFFICULTY, QUESTIONS_PER_DOMAIN).forEach((question) => {
        items.push({ engine, question });
      });
    });
    return items;
  }, []);

  // Snapshot the most recent prior benchmark RT per domain (for the comparison).
  const priorRtByDomain = useMemo(() => {
    const prior: Partial<Record<CognitiveDomain, number>> = {};
    const benchmarks = useEventLogStore
      .getState()
      .sessions.filter((s) => s.source === 'benchmark')
      .sort((a, b) => (a.completedAt < b.completedAt ? -1 : 1));
    benchmarks.forEach((s) => {
      prior[s.domain] = s.avgResponseTimeMs; // latest wins
    });
    return prior;
  }, []);

  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [subPhase, setSubPhase] = useState<SubPhase>('answer');
  const [userInput, setUserInput] = useState('');
  const [seqAnswer, setSeqAnswer] = useState<number[]>([]);
  const [summary, setSummary] = useState<DomainSummary[]>([]);

  const startedAtRef = useRef<number>(Date.now());
  const questionStartRef = useRef<number>(Date.now());
  const logsRef = useRef<
    { exerciseType: ExerciseType; domain: CognitiveDomain; interaction: InteractionKind; q: QuestionLog }[]
  >([]);

  const current = script[index];

  // Per-question setup: reset answer state; run a study timer for sequence games.
  useEffect(() => {
    if (phase !== 'quiz' || !current) return;
    setUserInput('');
    setSeqAnswer([]);
    const ms = current.engine.studyDurationMs?.(FIXED_DIFFICULTY);
    if (current.engine.meta.interaction === 'sequence-recall' && ms) {
      setSubPhase('study');
      const t = setTimeout(() => setSubPhase('answer'), ms);
      return () => clearTimeout(t);
    }
    setSubPhase('answer');
  }, [phase, index]);

  // Start the response-time clock when the answer phase begins.
  useEffect(() => {
    if (phase === 'quiz' && subPhase === 'answer') questionStartRef.current = Date.now();
  }, [phase, subPhase, index]);

  const finish = () => {
    // One benchmark session per domain (per fixed engine).
    const byType = new Map<
      ExerciseType,
      { domain: CognitiveDomain; interaction: InteractionKind; qs: QuestionLog[] }
    >();
    for (const entry of logsRef.current) {
      const g = byType.get(entry.exerciseType) ?? {
        domain: entry.domain,
        interaction: entry.interaction,
        qs: [],
      };
      g.qs.push(entry.q);
      byType.set(entry.exerciseType, g);
    }

    const summaries: DomainSummary[] = [];
    byType.forEach((g, exerciseType) => {
      logManualSession({
        source: 'benchmark',
        exerciseType,
        domain: g.domain,
        interaction: g.interaction,
        startDifficulty: FIXED_DIFFICULTY,
        startedAtMs: startedAtRef.current,
        questions: g.qs.map((q, i) => ({ ...q, index: i })),
      });
      const correct = g.qs.filter((q) => q.isCorrect).length;
      const rts = g.qs.map((q) => q.responseTimeMs).filter((n) => n > 0);
      summaries.push({
        domain: g.domain,
        accuracy: g.qs.length ? correct / g.qs.length : 0,
        avgRtMs: rts.length ? Math.round(rts.reduce((a, b) => a + b, 0) / rts.length) : 0,
        priorRtMs: priorRtByDomain[g.domain] ?? null,
      });
    });
    summaries.sort((a, b) => DOMAIN_ORDER.indexOf(a.domain) - DOMAIN_ORDER.indexOf(b.domain));

    markBenchmarkDone();
    setSummary(summaries);
    setPhase('summary');
  };

  const recordAndAdvance = (isCorrect: boolean, rawAnswer: string) => {
    const meta = current.engine.meta;
    logsRef.current.push({
      exerciseType: meta.type,
      domain: meta.domain,
      interaction: meta.interaction,
      q: {
        index: 0, // re-indexed per domain on finish
        prompt: current.question.prompt ?? current.question.displayText,
        correctAnswer: current.engine.correctAnswerLabel(current.question),
        userAnswer: current.engine.formatUserAnswer(rawAnswer),
        isCorrect,
        responseTimeMs: Date.now() - questionStartRef.current,
        parTimeMs: current.engine.parTimeMs(FIXED_DIFFICULTY),
        difficulty: FIXED_DIFFICULTY,
        pointsEarned: 0,
      },
    });

    if (index + 1 >= script.length) finish();
    else setIndex(index + 1);
  };

  const handleNumericNext = () => {
    if (userInput.trim() === '') return;
    recordAndAdvance(current.engine.isCorrect(current.question, userInput), userInput);
  };
  const handlePick = (choice: string) => {
    recordAndAdvance(current.engine.isCorrect(current.question, choice), choice);
  };
  const handleTapTile = (tileIndex: number) => {
    const seqLen = (current.question.payload?.sequence as string[] | undefined)?.length ?? 0;
    const tiles = current.question.choices ?? [];
    const next = [...seqAnswer, tileIndex];
    setSeqAnswer(next);
    if (next.length >= seqLen) {
      const raw = next.map((i) => tiles[i]).join(',');
      recordAndAdvance(current.engine.isCorrect(current.question, raw), raw);
    }
  };

  // ─── Intro ──────────────────────────────────────────────────────────────────
  if (phase === 'intro') {
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.introContent}>
          <Text style={styles.introEmoji}>📋</Text>
          <Text style={styles.introTitle}>Weekly check-in</Text>
          <Text style={styles.introBody}>
            A short, fixed test: the same {DOMAIN_ORDER.length} tasks at the same level every week. Because it
            never changes, it's the cleanest way to see if you're truly getting faster over time. About 3 minutes.
          </Text>
          <View style={styles.introActions}>
            <PrimaryButton label="Start check-in" onPress={() => setPhase('quiz')} variant="primary" />
            <PrimaryButton
              label="Later"
              onPress={() => navigation.goBack()}
              variant="ghost"
              style={{ marginTop: Spacing.sm }}
            />
          </View>
        </View>
      </View>
    );
  }

  // ─── Summary ──────────────────────────────────────────────────────────────────
  if (phase === 'summary') {
    return (
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <Text style={styles.summaryEmoji}>✅</Text>
        <Text style={styles.summaryTitle}>Check-in complete</Text>
        <Text style={styles.summaryBody}>
          Your speed on the fixed test, by skill, compared with your last check-in.
        </Text>

        <View style={styles.summaryList}>
          {summary.map((s) => {
            const meta = DOMAIN_META[s.domain];
            let delta = '';
            let deltaColor = Colors.textMuted;
            if (s.priorRtMs && s.avgRtMs > 0) {
              const pct = ((s.priorRtMs - s.avgRtMs) / s.priorRtMs) * 100;
              if (pct >= 3) { delta = `▼ ${Math.round(pct)}% faster`; deltaColor = Colors.successText; }
              else if (pct <= -3) { delta = `▲ ${Math.round(-pct)}% slower`; deltaColor = Colors.errorText; }
              else { delta = '≈ about the same'; }
            } else {
              delta = 'first check-in';
            }
            return (
              <View key={s.domain} style={styles.summaryRow}>
                <Text style={styles.summaryRowIcon}>{meta.icon}</Text>
                <View style={{ flex: 1 }}>
                  <View style={styles.summaryRowTop}>
                    <Text style={styles.summaryRowLabel}>{meta.label}</Text>
                    <Text style={[styles.summaryRowScore, { color: DomainText[s.domain] }]}>
                      {(s.avgRtMs / 1000).toFixed(1)}s
                    </Text>
                  </View>
                  <Text style={[styles.summaryRowMeta, { color: deltaColor }]}>
                    {delta} · {Math.round(s.accuracy * 100)}% correct
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        <PrimaryButton
          label="Done"
          onPress={() => navigation.goBack()}
          variant="primary"
          style={{ marginTop: Spacing.xl }}
        />
      </ScrollView>
    );
  }

  // ─── Quiz ─────────────────────────────────────────────────────────────────────
  const meta = DOMAIN_META[current.engine.meta.domain];
  const interaction = current.engine.meta.interaction;
  const isStudy = interaction === 'sequence-recall' && subPhase === 'study';
  const sequence = (current.question.payload?.sequence as string[] | undefined) ?? [];
  const tiles = current.question.choices ?? [];
  const promptText =
    current.question.prompt ??
    (interaction === 'numeric-input' ? 'What is' : interaction === 'multiple-choice' ? 'What comes next?' : 'Recall the sequence');
  const dtLen = current.question.displayText.length;
  const qFontSize = dtLen > 24 ? 22 : dtLen > 12 ? 34 : 48;

  return (
    <View style={[styles.flex, { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.lg }]}>
      <View style={styles.quizHeader}>
        <View style={styles.quizHeaderTop}>
          <View style={[styles.domainChip, { backgroundColor: `${meta.color}18` }]}>
            <Text style={styles.domainChipIcon}>{meta.icon}</Text>
            <Text style={[styles.domainChipLabel, { color: DomainText[current.engine.meta.domain] }]}>{meta.label}</Text>
          </View>
          <Text style={styles.quizCounter}>{index + 1} / {script.length}</Text>
        </View>
        <ProgressBar progress={(index + 1) / script.length} color={Colors.primaryText} height={6} />
      </View>

      <View style={styles.quizBody}>
        {isStudy ? (
          <>
            <Text style={styles.studyLabel}>🧠 Memorize the sequence</Text>
            <View style={styles.studyRow}>
              {sequence.map((s, i) => (
                <View key={i} style={styles.studySymbolWrap}>
                  <Text style={styles.studySymbol}>{s}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.studyHint}>Tap them back in order next</Text>
          </>
        ) : (
          <>
            <Text style={styles.prompt}>{promptText}</Text>
            {interaction === 'sequence-recall' ? (
              <View style={styles.slotsRow}>
                {sequence.map((_, k) => (
                  <View key={k} style={styles.slot}>
                    <Text style={styles.slotText}>{k < seqAnswer.length ? tiles[seqAnswer[k]] : ''}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[styles.questionText, { fontSize: qFontSize }]}>
                {interaction === 'numeric-input' ? `${current.question.displayText} = ?` : current.question.displayText}
              </Text>
            )}
          </>
        )}
      </View>

      {!isStudy && (
        <View style={styles.answerArea}>
          {interaction === 'numeric-input' && (
            <>
              <TextInput
                style={styles.answerInput}
                value={userInput}
                onChangeText={setUserInput}
                keyboardType="number-pad"
                placeholder="?"
                placeholderTextColor={Colors.textMuted}
                onSubmitEditing={handleNumericNext}
                returnKeyType="done"
                maxLength={5}
              />
              <PrimaryButton label="Next" onPress={handleNumericNext} variant="primary" />
            </>
          )}
          {interaction === 'multiple-choice' && (
            <ChoiceAnswer choices={current.question.choices ?? []} onPick={handlePick} />
          )}
          {interaction === 'sequence-recall' && (
            <SequenceTiles
              tiles={tiles}
              usedIndices={seqAnswer}
              onTap={handleTapTile}
              onUndo={() => setSeqAnswer((prev) => prev.slice(0, -1))}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  container: { paddingHorizontal: Spacing.lg },

  introContent: { paddingHorizontal: Spacing.xl, alignItems: 'center' },
  introEmoji: { fontSize: 72, marginBottom: Spacing.lg },
  introTitle: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text, textAlign: 'center', marginBottom: Spacing.md },
  introBody: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', lineHeight: 24, marginBottom: Spacing.xl },
  introActions: { alignSelf: 'stretch' },

  quizHeader: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.lg },
  quizHeaderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm },
  domainChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full },
  domainChipIcon: { fontSize: 16 },
  domainChipLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  quizCounter: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textSecondary },
  quizBody: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl, gap: Spacing.sm },
  prompt: { fontSize: FontSize.lg, color: Colors.textSecondary, fontWeight: FontWeight.medium },
  questionText: { fontSize: 48, fontWeight: FontWeight.extrabold, color: Colors.text, letterSpacing: -1, textAlign: 'center' },

  slotsRow: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap', justifyContent: 'center', marginVertical: Spacing.sm },
  slot: { width: 54, height: 54, borderRadius: Radius.md, borderWidth: 2, borderColor: Colors.border, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  slotText: { fontSize: 26 },

  studyLabel: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.text, marginBottom: Spacing.md },
  studyRow: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  studySymbolWrap: { width: 60, height: 60, borderRadius: Radius.md, backgroundColor: Colors.accentLight, alignItems: 'center', justifyContent: 'center' },
  studySymbol: { fontSize: 34 },
  studyHint: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: Spacing.lg },

  answerArea: { paddingHorizontal: Spacing.lg, gap: Spacing.md },
  answerInput: {
    height: 72,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 2,
    borderColor: Colors.primary,
    fontSize: 36,
    fontWeight: FontWeight.bold,
    color: Colors.text,
    textAlign: 'center',
    ...Shadow.sm,
  },

  summaryEmoji: { fontSize: 64, textAlign: 'center', marginBottom: Spacing.sm },
  summaryTitle: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text, textAlign: 'center', marginBottom: Spacing.sm },
  summaryBody: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: Spacing.xl },
  summaryList: { gap: Spacing.lg },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  summaryRowIcon: { fontSize: 28 },
  summaryRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  summaryRowLabel: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  summaryRowScore: { fontSize: FontSize.xl, fontWeight: FontWeight.extrabold },
  summaryRowMeta: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
});
