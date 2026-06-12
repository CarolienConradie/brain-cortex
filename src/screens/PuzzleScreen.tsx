import React, { useMemo, useRef, useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { Colors, FontSize, FontWeight, Spacing, Radius } from '../constants/theme';
import {
  useWorkoutStore,
  PUZZLE_TIME_MS,
  PUZZLE_XP_PER_CORRECT,
  PUZZLE_PERFECT_BONUS,
} from '../store/workoutStore';
import { useProgressStore } from '../store/progressStore';
import { useEventLogStore } from '../store/eventLogStore';
import { getEngine } from '../utils/engines';
import { getTodayDateStr } from '../utils/workoutScheduler';
import ChoiceAnswer from './exercises/interactions/ChoiceAnswer';
import PrimaryButton from '../components/PrimaryButton';

type Props = NativeStackScreenProps<RootStackParamList, 'Puzzle'>;
type Phase = 'intro' | 'playing' | 'done';

interface StepResult {
  prompt: string;
  correctAnswer: string;
  userAnswer: string | null;
  isCorrect: boolean;
  responseTimeMs: number;
}

export default function PuzzleScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const ensureDailyPuzzle = useWorkoutStore((s) => s.ensureDailyPuzzle);
  const solveDailyPuzzle = useProgressStore((s) => s.solveDailyPuzzle);
  const puzzleSolvedDate = useProgressStore((s) => s.puzzleSolvedDate);
  const logManualSession = useEventLogStore((s) => s.logManualSession);

  const puzzle = useMemo(() => ensureDailyPuzzle(), [ensureDailyPuzzle]);
  const steps = puzzle.steps;
  const alreadySolved = puzzleSolvedDate === getTodayDateStr();

  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [remainingMs, setRemainingMs] = useState(PUZZLE_TIME_MS);
  const [summary, setSummary] = useState<{ correctCount: number; earned: number; locked: boolean } | null>(null);

  // Refs for the timer / async-safe state.
  const idxRef = useRef(0);
  const resultsRef = useRef<StepResult[]>([]);
  const finishedRef = useRef(false);
  const deadlineRef = useRef(0);
  const qStartRef = useRef(0);
  const startedAtRef = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (tickRef.current) clearInterval(tickRef.current); }, []);

  const stopTick = () => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
  };

  const start = () => {
    finishedRef.current = false;
    resultsRef.current = [];
    idxRef.current = 0;
    setIndex(0);
    setSummary(null);
    const now = Date.now();
    startedAtRef.current = now;
    qStartRef.current = now;
    deadlineRef.current = now + PUZZLE_TIME_MS;
    setRemainingMs(PUZZLE_TIME_MS);
    setPhase('playing');
    stopTick();
    tickRef.current = setInterval(() => {
      const left = deadlineRef.current - Date.now();
      setRemainingMs(Math.max(0, left));
      if (left <= 0) finish();
    }, 100);
  };

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    stopTick();

    // Any steps not reached (timed out) count as unanswered → incorrect.
    for (let i = resultsRef.current.length; i < steps.length; i++) {
      const engine = getEngine(steps[i].exerciseType);
      resultsRef.current.push({
        prompt: steps[i].question.prompt ?? steps[i].question.displayText,
        correctAnswer: engine.correctAnswerLabel(steps[i].question),
        userAnswer: null,
        isCorrect: false,
        responseTimeMs: 0,
      });
    }

    const correctCount = resultsRef.current.filter((r) => r.isCorrect).length;
    const perfect = correctCount === steps.length;
    const earned = correctCount * PUZZLE_XP_PER_CORRECT + (perfect ? PUZZLE_PERFECT_BONUS : 0);

    logManualSession({
      source: 'puzzle',
      exerciseType: steps[0].exerciseType,
      domain: 'reasoning',
      interaction: 'multiple-choice',
      startDifficulty: 'hard',
      startedAtMs: startedAtRef.current,
      questions: resultsRef.current.map((r, i) => ({
        index: i,
        prompt: r.prompt,
        correctAnswer: r.correctAnswer,
        userAnswer: r.userAnswer,
        isCorrect: r.isCorrect,
        responseTimeMs: r.responseTimeMs,
        parTimeMs: Math.round(PUZZLE_TIME_MS / steps.length),
        difficulty: 'hard',
        pointsEarned: r.isCorrect ? PUZZLE_XP_PER_CORRECT : 0,
      })),
    });

    const locked = !alreadySolved && earned > 0;
    if (locked) solveDailyPuzzle(earned);
    setSummary({ correctCount, earned, locked });
    setPhase('done');
  };

  const handlePick = (choice: string) => {
    const step = steps[idxRef.current];
    const engine = getEngine(step.exerciseType);
    resultsRef.current.push({
      prompt: step.question.prompt ?? step.question.displayText,
      correctAnswer: engine.correctAnswerLabel(step.question),
      userAnswer: engine.formatUserAnswer(choice),
      isCorrect: engine.isCorrect(step.question, choice),
      responseTimeMs: Date.now() - qStartRef.current,
    });
    const next = idxRef.current + 1;
    if (next >= steps.length) {
      finish();
    } else {
      idxRef.current = next;
      setIndex(next);
      qStartRef.current = Date.now();
    }
  };

  const close = () => {
    stopTick();
    navigation.goBack();
  };

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const urgent = remainingMs <= 10_000;

  // ─── Already solved today ────────────────────────────────────────────────
  if (alreadySolved && phase === 'intro') {
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Text style={styles.bigEmoji}>🧩</Text>
        <Text style={styles.title}>Puzzle solved!</Text>
        <Text style={styles.body}>You've cleared today's challenge. A fresh one unlocks tomorrow.</Text>
        <View style={styles.actions}>
          <PrimaryButton label="Back" onPress={close} variant="primary" />
        </View>
      </View>
    );
  }

  // ─── Intro ────────────────────────────────────────────────────────────────
  if (phase === 'intro') {
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <TouchableOpacity style={[styles.closeBtn, { top: insets.top + 12 }]} onPress={close}>
          <Text style={styles.closeBtnText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.bigEmoji}>🧩</Text>
        <Text style={styles.kicker}>PUZZLE OF THE DAY</Text>
        <Text style={styles.title}>Beat the clock</Text>
        <Text style={styles.body}>
          {steps.length} tougher reasoning puzzles, one timer. Solve as many as you can before the{' '}
          {Math.round(PUZZLE_TIME_MS / 1000)} seconds run out — {PUZZLE_XP_PER_CORRECT} XP each, plus a{' '}
          {PUZZLE_PERFECT_BONUS} XP bonus for a clean sweep.
        </Text>
        <View style={styles.actions}>
          <PrimaryButton label="Start the challenge" onPress={start} variant="primary" />
          <PrimaryButton label="Maybe later" onPress={close} variant="ghost" style={{ marginTop: Spacing.sm }} />
        </View>
      </View>
    );
  }

  // ─── Done ───────────────────────────────────────────────────────────────────
  if (phase === 'done' && summary) {
    const { correctCount, earned, locked } = summary;
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Text style={styles.bigEmoji}>{earned > 0 ? '🎉' : '😅'}</Text>
        <Text style={styles.title}>
          {correctCount} / {steps.length} solved
        </Text>
        {earned > 0 ? (
          <Text style={styles.reward}>+{earned} XP</Text>
        ) : (
          <Text style={styles.body}>No points this time — give it another go.</Text>
        )}

        <View style={styles.breakdown}>
          {resultsRef.current.map((r, i) => (
            <View key={i} style={styles.breakdownRow}>
              <Text style={styles.breakdownIcon}>{r.isCorrect ? '✅' : '❌'}</Text>
              <Text style={styles.breakdownText} numberOfLines={1}>
                {r.prompt}
              </Text>
              {!r.isCorrect && (
                <Text style={styles.breakdownAnswer} numberOfLines={1}>
                  {r.correctAnswer}
                </Text>
              )}
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          {!locked && !alreadySolved && (
            <PrimaryButton label="Try again" onPress={start} variant="primary" />
          )}
          <PrimaryButton
            label="Back"
            onPress={close}
            variant={!locked && !alreadySolved ? 'ghost' : 'primary'}
            style={{ marginTop: Spacing.sm }}
          />
        </View>
      </View>
    );
  }

  // ─── Playing ──────────────────────────────────────────────────────────────
  const step = steps[index];
  const prompt = step.question.prompt ?? 'Solve it';
  const showDisplay = step.question.displayText && step.question.displayText !== prompt;

  return (
    <View style={[styles.flex, { paddingTop: insets.top + Spacing.sm, paddingBottom: insets.bottom + Spacing.lg }]}>
      {/* Top bar: close · progress dots · timer */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.topClose} onPress={close}>
          <Text style={styles.closeBtnText}>✕</Text>
        </TouchableOpacity>
        <View style={styles.dots}>
          {steps.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i < resultsRef.current.length
                  ? resultsRef.current[i].isCorrect
                    ? styles.dotCorrect
                    : styles.dotWrong
                  : i === index
                  ? styles.dotActive
                  : styles.dotPending,
              ]}
            />
          ))}
        </View>
        <View style={[styles.timerChip, urgent && styles.timerChipUrgent]}>
          <Text style={[styles.timerText, urgent && styles.timerTextUrgent]}>
            ⏱ 0:{String(secondsLeft).padStart(2, '0')}
          </Text>
        </View>
      </View>

      {/* Countdown bar */}
      <View style={styles.timerTrack}>
        <View
          style={[
            styles.timerFill,
            { width: `${(remainingMs / PUZZLE_TIME_MS) * 100}%`, backgroundColor: urgent ? Colors.error : Colors.primary },
          ]}
        />
      </View>

      <View style={styles.playArea}>
        <Text style={styles.counter}>
          Puzzle {index + 1} of {steps.length}
        </Text>
        <Text style={styles.prompt}>{prompt}</Text>
        {showDisplay && <Text style={styles.display}>{step.question.displayText}</Text>}
        <View style={styles.choicesWrap}>
          <ChoiceAnswer choices={step.question.choices ?? []} onPick={handlePick} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl },

  closeBtn: {
    position: 'absolute',
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  closeBtnText: { fontSize: 18, fontWeight: FontWeight.bold, color: Colors.textSecondary },

  bigEmoji: { fontSize: 64, marginBottom: Spacing.md },
  kicker: { fontSize: FontSize.sm, fontWeight: FontWeight.extrabold, color: Colors.primary, letterSpacing: 1, marginBottom: Spacing.xs },
  title: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text, textAlign: 'center', marginBottom: Spacing.sm },
  body: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', lineHeight: 24, marginBottom: Spacing.lg },
  reward: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.success, marginBottom: Spacing.md },
  actions: { alignSelf: 'stretch', marginTop: Spacing.md },

  // Top bar
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.lg, marginBottom: Spacing.sm },
  topClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dotPending: { backgroundColor: Colors.border },
  dotActive: { backgroundColor: Colors.primary },
  dotCorrect: { backgroundColor: Colors.success },
  dotWrong: { backgroundColor: Colors.error },

  timerChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full, backgroundColor: Colors.primaryLight },
  timerChipUrgent: { backgroundColor: '#FFE3E3' },
  timerText: { fontSize: FontSize.sm, fontWeight: FontWeight.extrabold, color: Colors.primary },
  timerTextUrgent: { color: Colors.error },

  timerTrack: { height: 5, backgroundColor: Colors.border, overflow: 'hidden', marginHorizontal: Spacing.lg, borderRadius: 3 },
  timerFill: { height: 5, borderRadius: 3 },

  // Play area
  playArea: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl, gap: Spacing.sm },
  counter: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textMuted },
  prompt: { fontSize: FontSize.lg, color: Colors.textSecondary, fontWeight: FontWeight.medium, textAlign: 'center' },
  display: { fontSize: 40, fontWeight: FontWeight.extrabold, color: Colors.text, textAlign: 'center', letterSpacing: -0.5, marginVertical: Spacing.sm },
  choicesWrap: { alignSelf: 'stretch', marginTop: Spacing.md },

  // Done breakdown
  breakdown: { alignSelf: 'stretch', gap: Spacing.sm, marginBottom: Spacing.lg },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  breakdownIcon: { fontSize: 16 },
  breakdownText: { flex: 1, fontSize: FontSize.sm, color: Colors.text },
  breakdownAnswer: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.success },
});
