import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CognitiveDomain, ExerciseQuestion, ExerciseType, InteractionKind } from '../../types';
import { baselineEngines } from './baselineScript';
import { Colors, DomainText, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../constants/theme';
import { ExerciseEngine } from '../../utils/engines';
import { useProgressStore } from '../../store/progressStore';
import { useEventLogStore, QuestionLog } from '../../store/eventLogStore';
import { DOMAIN_META } from '../../constants/domains';
import PrimaryButton from '../../components/PrimaryButton';
import ProgressBar from '../../components/ProgressBar';
import ChoiceAnswer from '../exercises/interactions/ChoiceAnswer';
import SequenceTiles from '../exercises/interactions/SequenceTiles';

const QUESTIONS_PER_DOMAIN = 2;

/** Map a domain accuracy (0–1) to an encouraging starting score (45–85). */
function baselineScoreFor(correct: number, total: number): number {
  const acc = total > 0 ? correct / total : 0;
  return Math.round(45 + acc * 40);
}

type Phase = 'intro' | 'quiz' | 'summary';
type SubPhase = 'study' | 'answer';

export default function BaselineScreen() {
  const insets = useSafeAreaInsets();
  const applyBaseline = useProgressStore((s) => s.applyBaseline);
  const logManualSession = useEventLogStore((s) => s.logManualSession);

  const script = useMemo(() => {
    const items: { engine: ExerciseEngine; question: ExerciseQuestion }[] = [];
    baselineEngines().forEach((engine) => {
      engine.generate('beginner', QUESTIONS_PER_DOMAIN).forEach((question) => {
        items.push({ engine, question });
      });
    });
    return items;
  }, []);

  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [subPhase, setSubPhase] = useState<SubPhase>('answer');
  const [userInput, setUserInput] = useState('');
  const [seqAnswer, setSeqAnswer] = useState<number[]>([]);
  const [scores, setScores] = useState<Partial<Record<CognitiveDomain, number>>>({});

  const perDomainRef = useRef<Record<string, { correct: number; total: number }>>({});

  // Per-question event log (the data-science dataset). Calibration is untimed,
  // but we still capture response time as "thinking time" per item.
  const startedAtRef = useRef<number>(Date.now());
  const questionStartRef = useRef<number>(Date.now());
  const qlogsRef = useRef<
    { exerciseType: ExerciseType; domain: CognitiveDomain; interaction: InteractionKind; q: QuestionLog }[]
  >([]);

  const current = script[index];

  // Per-question setup: reset answer state; run a study timer for memory.
  useEffect(() => {
    if (phase !== 'quiz' || !current) return;
    setUserInput('');
    setSeqAnswer([]);
    const ms = current.engine.studyDurationMs?.('beginner');
    if (current.engine.meta.interaction === 'sequence-recall' && ms) {
      setSubPhase('study');
      const t = setTimeout(() => setSubPhase('answer'), ms);
      return () => clearTimeout(t);
    }
    setSubPhase('answer');
  }, [phase, index]);

  // Start the response-time clock whenever the answer phase begins.
  useEffect(() => {
    if (phase === 'quiz' && subPhase === 'answer') questionStartRef.current = Date.now();
  }, [phase, subPhase, index]);

  // On finish, write one baseline session per exercise type to the event log.
  const flushLogs = () => {
    const byType = new Map<
      ExerciseType,
      { domain: CognitiveDomain; interaction: InteractionKind; qs: QuestionLog[] }
    >();
    for (const entry of qlogsRef.current) {
      const g = byType.get(entry.exerciseType) ?? {
        domain: entry.domain,
        interaction: entry.interaction,
        qs: [],
      };
      g.qs.push(entry.q);
      byType.set(entry.exerciseType, g);
    }
    byType.forEach((g, exerciseType) => {
      logManualSession({
        source: 'baseline',
        exerciseType,
        domain: g.domain,
        interaction: g.interaction,
        startDifficulty: 'beginner',
        startedAtMs: startedAtRef.current,
        questions: g.qs.map((q, i) => ({ ...q, index: i })),
      });
    });
  };

  const recordAndAdvance = (isCorrect: boolean, rawAnswer: string) => {
    const meta = current.engine.meta;
    qlogsRef.current.push({
      exerciseType: meta.type,
      domain: meta.domain,
      interaction: meta.interaction,
      q: {
        index: 0, // re-indexed per exercise type on flush
        prompt: current.question.prompt ?? current.question.displayText,
        correctAnswer: current.engine.correctAnswerLabel(current.question),
        userAnswer: current.engine.formatUserAnswer(rawAnswer),
        isCorrect,
        responseTimeMs: Date.now() - questionStartRef.current,
        parTimeMs: 0, // calibration is untimed
        difficulty: 'beginner',
        pointsEarned: 0,
      },
    });

    const domain = meta.domain;
    const cur = perDomainRef.current[domain] ?? { correct: 0, total: 0 };
    perDomainRef.current[domain] = {
      correct: cur.correct + (isCorrect ? 1 : 0),
      total: cur.total + 1,
    };

    if (index + 1 >= script.length) {
      const finalScores: Partial<Record<CognitiveDomain, number>> = {};
      (Object.keys(perDomainRef.current) as CognitiveDomain[]).forEach((d) => {
        const { correct, total } = perDomainRef.current[d];
        finalScores[d] = baselineScoreFor(correct, total);
      });
      flushLogs();
      setScores(finalScores);
      setPhase('summary');
    } else {
      setIndex(index + 1);
    }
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

  // ─── Intro ────────────────────────────────────────────────────────────────
  if (phase === 'intro') {
    const domainCount = new Set(script.map((s) => s.engine.meta.domain)).size;
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.introContent}>
          <Text style={styles.introEmoji}>🧠</Text>
          <Text style={styles.introTitle}>Let's find your starting point</Text>
          <Text style={styles.introBody}>
            A quick calibration across {domainCount} skills, about 2 minutes. There's no pass or fail;
            just answer as best you can so we can track your progress from day one.
          </Text>
          <View style={styles.introActions}>
            <PrimaryButton label="Begin calibration" onPress={() => setPhase('quiz')} variant="primary" />
            <PrimaryButton
              label="Skip for now"
              onPress={() => applyBaseline({})}
              variant="ghost"
              style={{ marginTop: Spacing.sm }}
            />
          </View>
        </View>
      </View>
    );
  }

  // ─── Summary ──────────────────────────────────────────────────────────────
  if (phase === 'summary') {
    const entries = Object.entries(scores) as [CognitiveDomain, number][];
    return (
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <Text style={styles.summaryEmoji}>🎯</Text>
        <Text style={styles.summaryTitle}>Your starting point</Text>
        <Text style={styles.summaryBody}>
          These are your baseline scores. Train daily and watch them climb.
        </Text>

        <View style={styles.summaryList}>
          {entries.map(([domain, score]) => {
            const meta = DOMAIN_META[domain];
            return (
              <View key={domain} style={styles.summaryRow}>
                <Text style={styles.summaryRowIcon}>{meta.icon}</Text>
                <View style={{ flex: 1 }}>
                  <View style={styles.summaryRowTop}>
                    <Text style={styles.summaryRowLabel}>{meta.label}</Text>
                    <Text style={[styles.summaryRowScore, { color: DomainText[domain] }]}>
                      {score}
                      <Text style={styles.summaryRowMax}>/100</Text>
                    </Text>
                  </View>
                  <ProgressBar progress={score / 100} color={meta.color} height={8} animated />
                </View>
              </View>
            );
          })}
        </View>

        <PrimaryButton
          label="Start training"
          onPress={() => applyBaseline(scores)}
          variant="primary"
          style={{ marginTop: Spacing.xl }}
        />
      </ScrollView>
    );
  }

  // ─── Quiz ─────────────────────────────────────────────────────────────────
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
      {/* Progress header */}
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

      {/* Answer area */}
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

  // Intro
  introContent: { paddingHorizontal: Spacing.xl, alignItems: 'center' },
  introEmoji: { fontSize: 72, marginBottom: Spacing.lg },
  introTitle: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  introBody: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Spacing.xl,
  },
  introActions: { alignSelf: 'stretch' },

  // Quiz
  quizHeader: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.lg },
  quizHeaderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm },
  domainChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full },
  domainChipIcon: { fontSize: 16 },
  domainChipLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  quizCounter: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textSecondary },
  quizBody: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl, gap: Spacing.sm },
  prompt: { fontSize: FontSize.lg, color: Colors.textSecondary, fontWeight: FontWeight.medium },
  questionText: {
    fontSize: 48,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    letterSpacing: -1,
    textAlign: 'center',
  },

  // Sequence recall
  slotsRow: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap', justifyContent: 'center', marginVertical: Spacing.sm },
  slot: {
    width: 54,
    height: 54,
    borderRadius: Radius.md,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotText: { fontSize: 26 },

  // Study
  studyLabel: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.text, marginBottom: Spacing.md },
  studyRow: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  studySymbolWrap: {
    width: 60,
    height: 60,
    borderRadius: Radius.md,
    backgroundColor: Colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studySymbol: { fontSize: 34 },
  studyHint: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: Spacing.lg },

  // Answer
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

  // Summary
  summaryEmoji: { fontSize: 64, textAlign: 'center', marginBottom: Spacing.sm },
  summaryTitle: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  summaryBody: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: Spacing.xl,
  },
  summaryList: { gap: Spacing.lg },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  summaryRowIcon: { fontSize: 28 },
  summaryRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  summaryRowLabel: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  summaryRowScore: { fontSize: FontSize.xl, fontWeight: FontWeight.extrabold },
  summaryRowMax: { fontSize: FontSize.xs, fontWeight: FontWeight.medium, color: Colors.textMuted },
});
