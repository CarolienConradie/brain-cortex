import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ExerciseQuestion,
  GamePhase,
  QuestionResult,
  RootStackParamList,
} from '../../types';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../constants/theme';
import { scoreQuestion, buildSessionResult } from '../../utils/scoringEngine';
import { getEngine } from '../../utils/engines';
import { useGameTimer } from '../../hooks/useGameTimer';
import { useWorkoutStore } from '../../store/workoutStore';
import { useProgressStore } from '../../store/progressStore';

type Props = NativeStackScreenProps<RootStackParamList, 'ExerciseGame'>;

const TOTAL_QUESTIONS = 10;
const FEEDBACK_MS = 900;
const COUNTDOWN_START = 3;

export default function ExerciseGameScreen({ navigation, route }: Props) {
  const { difficulty, exerciseType, workoutDate, workoutExerciseId } = route.params;
  const markExerciseComplete = useWorkoutStore((s) => s.markExerciseComplete);
  const recordExercise = useProgressStore((s) => s.recordExercise);
  const insets = useSafeAreaInsets();
  const timer = useGameTimer();

  // ─── Engine (resolved from registry) ────────────────────────────────────────
  const engine = useMemo(() => getEngine(exerciseType), [exerciseType]);
  const timeLimitMs = useMemo(() => engine.timeLimitMs(difficulty), [engine, difficulty]);

  // ─── Questions (generated once) ────────────────────────────────────────────
  const questions = useMemo<ExerciseQuestion[]>(
    () => engine.generate(difficulty, TOTAL_QUESTIONS),
    []
  );

  // ─── Game state ─────────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<GamePhase>('loading');
  const [countdownNum, setCountdownNum] = useState<number>(COUNTDOWN_START);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userInput, setUserInput] = useState('');
  const [results, setResults] = useState<QuestionResult[]>([]);
  const [lastIsCorrect, setLastIsCorrect] = useState(false);
  const [streak, setStreak] = useState(0);
  const [runningScore, setRunningScore] = useState(0);

  // Refs to avoid stale closures in timers/animations
  const streakRef = useRef(0);
  const resultsRef = useRef<QuestionResult[]>([]);
  const inputRef = useRef<TextInput>(null);
  const isMounted = useRef(true);

  // ─── Animations ─────────────────────────────────────────────────────────────
  const timerBarAnim = useRef(new Animated.Value(1)).current;
  const timerAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const countdownScale = useRef(new Animated.Value(0.4)).current;
  const countdownOpacity = useRef(new Animated.Value(0)).current;
  const feedbackOpacity = useRef(new Animated.Value(0)).current;
  const questionSlide = useRef(new Animated.Value(30)).current;
  const questionOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      timerAnimRef.current?.stop();
    };
  }, []);

  // ─── Phase: loading → countdown ────────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => {
      if (isMounted.current) beginCountdown();
    }, 400);
    return () => clearTimeout(t);
  }, []);

  // ─── Countdown ──────────────────────────────────────────────────────────────
  const animateCountdownNumber = useCallback(() => {
    countdownScale.setValue(0.4);
    countdownOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(countdownScale, { toValue: 1, tension: 120, friction: 6, useNativeDriver: true }),
      Animated.timing(countdownOpacity, { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
  }, []);

  const beginCountdown = useCallback(() => {
    timer.startSession();
    setPhase('countdown');
    let n = COUNTDOWN_START;
    setCountdownNum(n);
    animateCountdownNumber();

    const interval = setInterval(() => {
      if (!isMounted.current) { clearInterval(interval); return; }
      n--;
      if (n < 0) {
        clearInterval(interval);
        beginQuestion(0);
      } else {
        setCountdownNum(n);
        animateCountdownNumber();
      }
    }, 1000);
  }, []);

  // ─── Question phase ──────────────────────────────────────────────────────────
  const beginQuestion = useCallback((index: number) => {
    if (!isMounted.current) return;
    setCurrentIndex(index);
    setUserInput('');
    setPhase('question');
    timer.startQuestion();

    // Slide question in
    questionSlide.setValue(24);
    questionOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(questionSlide, { toValue: 0, tension: 80, friction: 10, useNativeDriver: true }),
      Animated.timing(questionOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();

    // Animate timer bar from full to empty over the time limit
    timerBarAnim.setValue(1);
    const anim = Animated.timing(timerBarAnim, {
      toValue: 0,
      duration: timeLimitMs,
      useNativeDriver: false,
    });
    timerAnimRef.current = anim;
    anim.start(({ finished }) => {
      if (finished && isMounted.current) handleTimeout(index);
    });

    setTimeout(() => inputRef.current?.focus(), 150);
  }, [difficulty, timeLimitMs]);

  // ─── Timeout (time ran out) ──────────────────────────────────────────────────
  const handleTimeout = useCallback((index: number) => {
    if (!isMounted.current) return;
    commitAnswer(index, null);
  }, []);

  // ─── Submit ──────────────────────────────────────────────────────────────────
  const handleSubmit = useCallback(() => {
    if (phase !== 'question' || userInput.trim() === '') return;
    timerAnimRef.current?.stop();
    timerAnimRef.current = null;
    commitAnswer(currentIndex, userInput);
  }, [phase, userInput, currentIndex]);

  const commitAnswer = useCallback(
    (index: number, rawAnswer: string | null) => {
      const question = questions[index];
      const responseTime = timer.getQuestionElapsed();
      const isCorrect = rawAnswer !== null && engine.isCorrect(question, rawAnswer);

      const newStreak = isCorrect ? streakRef.current + 1 : 0;
      streakRef.current = newStreak;
      if (isMounted.current) {
        setStreak(newStreak);
        setLastIsCorrect(isCorrect);
      }

      const points = scoreQuestion(isCorrect, responseTime, timeLimitMs, newStreak);

      const result: QuestionResult = {
        question,
        userAnswerLabel: rawAnswer === null ? null : engine.formatUserAnswer(rawAnswer),
        correctAnswerLabel: engine.correctAnswerLabel(question),
        isCorrect,
        responseTimeMs: Math.min(responseTime, timeLimitMs),
        pointsEarned: points,
        timeLimitMs,
      };

      const newResults = [...resultsRef.current, result];
      resultsRef.current = newResults;

      if (isMounted.current) {
        setResults(newResults);
        setRunningScore((s) => s + points);
        setPhase('feedback');
      }

      // Feedback flash
      feedbackOpacity.setValue(0.9);
      Animated.timing(feedbackOpacity, {
        toValue: 0,
        duration: FEEDBACK_MS - 100,
        useNativeDriver: true,
      }).start();

      // Advance
      const t = setTimeout(() => {
        if (!isMounted.current) return;
        if (index + 1 >= TOTAL_QUESTIONS) {
          finishGame(newResults);
        } else {
          beginQuestion(index + 1);
        }
      }, FEEDBACK_MS);

      return () => clearTimeout(t);
    },
    [questions, difficulty, engine, timeLimitMs]
  );

  // ─── Finish ──────────────────────────────────────────────────────────────────
  const finishGame = useCallback((finalResults: QuestionResult[]) => {
    setPhase('done');
    const sessionResult = buildSessionResult(
      finalResults,
      exerciseType,
      difficulty,
      timer.getSessionElapsed()
    );
    recordExercise(sessionResult);
    if (workoutDate && workoutExerciseId) {
      markExerciseComplete(workoutDate, workoutExerciseId, sessionResult.totalScore);
    }
    setTimeout(() => {
      if (isMounted.current) {
        navigation.replace('Results', { sessionResult, workoutDate, workoutExerciseId });
      }
    }, 300);
  }, [exerciseType, difficulty, navigation, workoutDate, workoutExerciseId, markExerciseComplete, recordExercise]);

  // ─── Back / quit ─────────────────────────────────────────────────────────────
  const handleQuit = () => {
    Alert.alert('Quit Exercise?', 'Your progress will be lost.', [
      { text: 'Keep Going', style: 'cancel' },
      {
        text: 'Quit',
        style: 'destructive',
        onPress: () => {
          timerAnimRef.current?.stop();
          navigation.goBack();
        },
      },
    ]);
  };

  // ─── Derived display values ───────────────────────────────────────────────
  const question = questions[currentIndex];
  const difficultyColor = { easy: Colors.success, medium: Colors.warning, hard: Colors.error }[difficulty];
  const timerBarColor = timerBarAnim.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [Colors.error, Colors.warning, Colors.success],
  });
  const timerBarWidth = timerBarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  // ─── Countdown screen ────────────────────────────────────────────────────────
  if (phase === 'loading' || phase === 'countdown') {
    const label = phase === 'loading' ? '' : countdownNum === 0 ? 'GO!' : String(countdownNum);
    return (
      <View style={[styles.fullScreen, { backgroundColor: Colors.primary }]}>
        <TouchableOpacity style={[styles.quitBtn, { top: insets.top + 16 }]} onPress={handleQuit}>
          <Text style={styles.quitBtnText}>✕</Text>
        </TouchableOpacity>
        <Animated.View style={{ transform: [{ scale: countdownScale }], opacity: countdownOpacity }}>
          <Text style={styles.countdownNumber}>{label}</Text>
        </Animated.View>
        <Text style={styles.countdownSub}>
          {phase === 'loading' ? 'Get ready…' : 'Get ready!'}
        </Text>
        <View style={[styles.difficultyPill, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
          <Text style={styles.difficultyPillText}>
            {difficulty.toUpperCase()} · {timeLimitMs / 1000}s per question
          </Text>
        </View>
      </View>
    );
  }

  // ─── Done (brief transition state) ──────────────────────────────────────────
  if (phase === 'done') {
    return <View style={[styles.fullScreen, { backgroundColor: Colors.background }]} />;
  }

  // ─── Question / feedback screen ──────────────────────────────────────────────
  const correctCount = results.filter((r) => r.isCorrect).length;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.flex, { backgroundColor: Colors.background }]}>
        {/* Top bar */}
        <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
          <TouchableOpacity style={styles.quitBtnDark} onPress={handleQuit}>
            <Text style={styles.quitBtnDarkText}>✕</Text>
          </TouchableOpacity>

          <View style={styles.progressDots}>
            {questions.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  i < results.length
                    ? results[i].isCorrect
                      ? styles.dotCorrect
                      : styles.dotWrong
                    : i === currentIndex
                    ? styles.dotActive
                    : styles.dotPending,
                ]}
              />
            ))}
          </View>

          <View style={styles.scoreChip}>
            <Text style={styles.scoreChipText}>⚡ {runningScore}</Text>
          </View>
        </View>

        {/* Timer bar */}
        <View style={styles.timerTrack}>
          <Animated.View
            style={[styles.timerFill, { width: timerBarWidth, backgroundColor: timerBarColor }]}
          />
        </View>

        {/* Question card */}
        <View style={styles.questionArea}>
          <View style={styles.metaRow}>
            <Text style={styles.questionCounter}>
              {currentIndex + 1} / {TOTAL_QUESTIONS}
            </Text>
            {streak >= 2 && (
              <View style={styles.streakBadge}>
                <Text style={styles.streakText}>🔥 {streak} streak</Text>
              </View>
            )}
            <View style={[styles.difficultyBadgeSmall, { backgroundColor: `${difficultyColor}20` }]}>
              <Text style={[styles.difficultyBadgeText, { color: difficultyColor }]}>
                {difficulty}
              </Text>
            </View>
          </View>

          <Text style={styles.prompt}>What is</Text>
          <Animated.Text
            style={[
              styles.questionText,
              { opacity: questionOpacity, transform: [{ translateY: questionSlide }] },
            ]}
          >
            {question?.displayText} = ?
          </Animated.Text>

          <Text style={styles.correctCount}>
            ✓ {correctCount} correct
          </Text>
        </View>

        {/* Answer input */}
        <View style={styles.answerArea}>
          <TextInput
            ref={inputRef}
            style={styles.answerInput}
            value={userInput}
            onChangeText={setUserInput}
            keyboardType="number-pad"
            placeholder="?"
            placeholderTextColor={Colors.textMuted}
            onSubmitEditing={handleSubmit}
            returnKeyType="done"
            maxLength={5}
            editable={phase === 'question'}
            selectTextOnFocus
          />

          <TouchableOpacity
            style={[
              styles.submitBtn,
              (!userInput.trim() || phase !== 'question') && styles.submitBtnDisabled,
            ]}
            onPress={handleSubmit}
            disabled={!userInput.trim() || phase !== 'question'}
            activeOpacity={0.8}
          >
            <Text style={styles.submitBtnText}>Submit →</Text>
          </TouchableOpacity>
        </View>

        {/* Feedback overlay */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.feedbackOverlay,
            {
              opacity: feedbackOpacity,
              backgroundColor: lastIsCorrect
                ? `${Colors.success}22`
                : `${Colors.error}22`,
            },
          ]}
        >
          <Text style={styles.feedbackIcon}>{lastIsCorrect ? '✓' : '✗'}</Text>
          {!lastIsCorrect && question && (
            <Text style={styles.feedbackCorrect}>
              Answer: {engine.correctAnswerLabel(question)}
            </Text>
          )}
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fullScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  quitBtn: {
    position: 'absolute',
    right: Spacing.lg,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quitBtnText: { fontSize: 16, color: Colors.white, fontWeight: FontWeight.semibold },
  countdownNumber: {
    fontSize: 120,
    fontWeight: FontWeight.extrabold,
    color: Colors.white,
    lineHeight: 130,
  },
  countdownSub: { fontSize: FontSize.lg, color: 'rgba(255,255,255,0.75)' },
  difficultyPill: {
    marginTop: Spacing.lg,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  difficultyPillText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: 'rgba(255,255,255,0.9)',
    letterSpacing: 0.5,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.background,
  },
  quitBtnDark: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quitBtnDarkText: { fontSize: 14, color: Colors.textSecondary, fontWeight: FontWeight.semibold },
  progressDots: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  dot: { width: 20, height: 6, borderRadius: 3 },
  dotPending: { backgroundColor: Colors.border },
  dotActive: { backgroundColor: Colors.primary, width: 24 },
  dotCorrect: { backgroundColor: Colors.success },
  dotWrong: { backgroundColor: Colors.error },
  scoreChip: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  scoreChipText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  timerTrack: {
    height: 5,
    backgroundColor: Colors.border,
    overflow: 'hidden',
  },
  timerFill: { height: 5 },
  questionArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    gap: Spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  questionCounter: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  streakBadge: {
    backgroundColor: '#FFF4E0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  streakText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: Colors.warning,
  },
  difficultyBadgeSmall: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  difficultyBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  prompt: {
    fontSize: FontSize.lg,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  questionText: {
    fontSize: 54,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    letterSpacing: -1,
    textAlign: 'center',
  },
  correctCount: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    marginTop: Spacing.sm,
  },
  answerArea: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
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
  submitBtn: {
    height: 56,
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: { opacity: 0.4 },
  submitBtnText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.white,
  },
  feedbackOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackIcon: {
    fontSize: 72,
    color: Colors.text,
  },
  feedbackCorrect: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.text,
    marginTop: Spacing.sm,
  },
});
