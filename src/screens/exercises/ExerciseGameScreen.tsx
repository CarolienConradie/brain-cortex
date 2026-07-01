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
  Difficulty,
  ExerciseQuestion,
  GamePhase,
  InteractionKind,
  QuestionResult,
  RootStackParamList,
} from '../../types';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../constants/theme';
import { scoreQuestion, buildSessionResult } from '../../utils/scoringEngine';
import { stepWithinSession } from '../../utils/difficultyEngine';
import { getEngine, getEnginesForDomain, getAvailableEngines, ExerciseEngine } from '../../utils/engines';
import { getProgression } from '../../utils/engines/progressions';
import { DifficultyVector, LevelSpec, getLevel } from '../../utils/engines/levelSpec';
import { DOMAIN_META } from '../../constants/domains';
import { useGameTimer } from '../../hooks/useGameTimer';
import { useWorkoutStore } from '../../store/workoutStore';
import { useProgressStore } from '../../store/progressStore';
import { useEventLogStore } from '../../store/eventLogStore';
import { useMistakeStore } from '../../store/mistakeStore';
import { hapticLight, hapticSuccess, hapticError, hapticHeavy, hapticSelection } from '../../utils/haptics';
import ChoiceAnswer from './interactions/ChoiceAnswer';
import SequenceTiles from './interactions/SequenceTiles';

type Props = NativeStackScreenProps<RootStackParamList, 'ExerciseGame'>;

const FEEDBACK_MS = 900;
const COUNTDOWN_START = 3;
const RESPONSE_TIME_CAP_MS = 60_000; // data hygiene: ignore "walked away" outliers

/**
 * How many questions a session should contain, given the player's level and
 * whether it's a boss round. Level 1 is intentionally shorter so the very first
 * exercise feels like a low-friction win; higher levels get longer for more
 * signal, and boss rounds get the longest session for a real challenge. The
 * ramp keeps going past L9 so the top of the ladder feels like a real test of
 * sustained focus rather than just "L1 with tighter par."
 */
function getQuestionCount(level: number | undefined, isBoss: boolean): number {
  if (isBoss) return 15;
  if (level == null) return 10; // legacy difficulty-only sessions
  if (level <= 1) return 5;
  if (level <= 3) return 7;
  if (level <= 6) return 10;
  if (level <= 9) return 12;
  return 14;
}

/**
 * A subtle count-up stopwatch shown during a question. There is no limit and no
 * failure state — it just reflects how long you're taking, reinforcing the goal
 * of getting faster. Self-updates on its own interval so the parent screen does
 * not re-render every tick.
 */
function Stopwatch({
  getElapsed,
  running,
  resetKey,
}: {
  getElapsed: () => number;
  running: boolean;
  resetKey: number;
}) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!running) return;
    setMs(0);
    const id = setInterval(() => setMs(getElapsed()), 100);
    return () => clearInterval(id);
  }, [running, resetKey, getElapsed]);
  return <Text style={styles.stopwatch}>⏱ {(ms / 1000).toFixed(1)}s</Text>;
}

export default function ExerciseGameScreen({ navigation, route }: Props) {
  const { difficulty, exerciseType, workoutDate, workoutExerciseId, source, mix, level, marathon, marathonLevels } = route.params;
  const markExerciseComplete = useWorkoutStore((s) => s.markExerciseComplete);
  const recordExercise = useProgressStore((s) => s.recordExercise);
  const logSession = useEventLogStore((s) => s.logSession);
  const recordMistake = useMistakeStore((s) => s.recordMistake);
  const insets = useSafeAreaInsets();
  const timer = useGameTimer();

  // ─── Engine(s) ────────────────────────────────────────────────────────────────
  const engine = useMemo(() => getEngine(exerciseType), [exerciseType]);
  const domain = engine.meta.domain;
  // Engine pool for this session:
  //   - marathon: every non-hidden anchor (5 games across 5 domains) — the
  //     Daily Skill Marathon workout, each pulling from its own current level.
  //   - mix: the domain's games (led by the chosen one).
  //   - default: single-engine drill.
  const enginePool = useMemo<ExerciseEngine[]>(
    () => {
      if (marathon) return getAvailableEngines();
      if (mix) return [engine, ...getEnginesForDomain(domain).filter((e) => e !== engine)];
      return [engine];
    },
    [marathon, mix, engine, domain]
  );

  // Level-driven session: resolve the level spec once. The engine reads the
  // vector knobs; the screen reads isBoss for SessionResult. When the player
  // launched from a workout or the legacy difficulty buttons, `level` is
  // undefined and engines fall back to the Difficulty-keyed defaults.
  const levelSpec = useMemo<LevelSpec | undefined>(() => {
    if (level == null) return undefined;
    const progression = getProgression(exerciseType);
    if (!progression) return undefined;
    return getLevel(progression, level);
  }, [level, exerciseType]);
  const levelVector: DifficultyVector | undefined = levelSpec?.vector;
  const useVector = levelVector != null;
  const isBossRound = Boolean(levelSpec?.isBoss);

  const startParTime = useMemo(
    () => engine.parTimeMs(difficulty, levelVector),
    [engine, difficulty, levelVector]
  );

  // Question count scales with the player's level. Level 1 is short and gentle;
  // higher levels and boss rounds are longer. Memoised so it never changes
  // mid-session.
  const totalQuestions = useMemo(
    () => getQuestionCount(level, isBossRound),
    [level, isBossRound]
  );

  // ─── Game state ─────────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<GamePhase>('loading');
  const [countdownNum, setCountdownNum] = useState<number>(COUNTDOWN_START);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<ExerciseQuestion | null>(null);
  const [liveInteraction, setLiveInteraction] = useState<InteractionKind>(engine.meta.interaction);
  const [userInput, setUserInput] = useState('');
  const [seqAnswer, setSeqAnswer] = useState<number[]>([]);
  const [results, setResults] = useState<QuestionResult[]>([]);
  const [lastIsCorrect, setLastIsCorrect] = useState(false);
  const [streak, setStreak] = useState(0);
  /** Whether the current question's on-demand hint (hintLevel === 1) is
   *  already revealed. Reset per question. */
  const [hintRevealed, setHintRevealed] = useState(false);
  const [runningScore, setRunningScore] = useState(0);

  // Refs (avoid stale closures in timers/callbacks)
  const streakRef = useRef(0);
  const resultsRef = useRef<QuestionResult[]>([]);
  /** Counts how many times the player tapped "Show hint" across the session.
   *  Surfaced in SessionResult so the noHintCompletions unlock criterion
   *  becomes a real gate (a session counts as no-hint only when this is 0). */
  const hintsUsedRef = useRef(0);
  const inputRef = useRef<TextInput>(null);
  const isMounted = useRef(true);
  const studyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Adaptive (CAT) refs
  const liveDiffRef = useRef<Difficulty>(difficulty);
  const recentRef = useRef<boolean[]>([]);                 // correctness since last difficulty change
  const currentQuestionRef = useRef<ExerciseQuestion | null>(null);
  const currentEngineRef = useRef<ExerciseEngine>(engine);
  const currentParTimeRef = useRef<number>(startParTime);
  const lastKeyRef = useRef<string>('');                   // avoids back-to-back duplicate questions

  // ─── Animations ─────────────────────────────────────────────────────────────
  const studyBarAnim = useRef(new Animated.Value(1)).current;
  const studyAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const countdownScale = useRef(new Animated.Value(0.4)).current;
  const countdownOpacity = useRef(new Animated.Value(0)).current;
  const feedbackOpacity = useRef(new Animated.Value(0)).current;
  const questionSlide = useRef(new Animated.Value(30)).current;
  const questionOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      studyAnimRef.current?.stop();
      if (studyTimeoutRef.current) clearTimeout(studyTimeoutRef.current);
    };
  }, []);

  // ─── loading → countdown ─────────────────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => {
      if (isMounted.current) beginCountdown();
    }, 400);
    return () => clearTimeout(t);
  }, []);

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

  // ─── Question entry: generate at the live difficulty, then study/recall ──────
  const beginQuestion = useCallback((index: number) => {
    if (!isMounted.current) return;

    const diff = liveDiffRef.current;
    // Rotate through the domain's games (pool[0] is the chosen one).
    const qEngine = enginePool[index % enginePool.length];
    currentEngineRef.current = qEngine;
    const keyOf = (x: ExerciseQuestion) => {
      const seq = x.payload?.sequence;
      return Array.isArray(seq) ? (seq as string[]).join(',') : x.displayText;
    };
    // Resolve which vector this engine should use for this question.
    //   - marathon: each engine pulls from its OWN current level so every
    //     question feels like part of the player's real climb.
    //   - primary engine in mix/single mode: use the shared levelVector.
    //   - sibling engines in mix mode: no vector; engine falls back to the
    //     Difficulty-keyed defaults.
    let vectorForCall = qEngine === engine ? levelVector : undefined;
    if (marathon) {
      const perEngineLevel = marathonLevels?.[qEngine.meta.type] ?? 1;
      const perEngineProg = getProgression(qEngine.meta.type);
      if (perEngineProg) {
        vectorForCall = getLevel(perEngineProg, perEngineLevel)?.vector;
      }
    }
    let q = qEngine.generateOne(diff, vectorForCall);
    let attempts = 0;
    while (attempts < 4 && keyOf(q) === lastKeyRef.current) {
      q = qEngine.generateOne(diff, vectorForCall);
      attempts++;
    }
    lastKeyRef.current = keyOf(q);
    currentQuestionRef.current = q;
    currentParTimeRef.current = qEngine.parTimeMs(diff, vectorForCall);

    // Per-question interaction wins over the engine's default — lets a single
    // engine emit different question formats (Mental Math mixes solve,
    // missing-operator, and compare formats per session).
    const questionInteraction = q.interaction ?? qEngine.meta.interaction;
    setCurrentQuestion(q);
    setLiveInteraction(questionInteraction);
    setCurrentIndex(index);
    setUserInput('');
    setSeqAnswer([]);
    setHintRevealed(false);

    const studyMs = qEngine.studyDurationMs?.(diff, vectorForCall);
    if (questionInteraction === 'sequence-recall' && studyMs) {
      beginStudy(index, studyMs, q);
    } else {
      beginRecall(index);
    }
  }, [enginePool, engine, levelVector]);

  const beginStudy = useCallback((index: number, studyMs: number, _q: ExerciseQuestion) => {
    setPhase('study');
    studyBarAnim.setValue(1);
    const anim = Animated.timing(studyBarAnim, { toValue: 0, duration: studyMs, useNativeDriver: false });
    studyAnimRef.current = anim;
    anim.start();
    studyTimeoutRef.current = setTimeout(() => {
      if (isMounted.current) beginRecall(index);
    }, studyMs);
  }, []);

  const beginRecall = useCallback((_index: number) => {
    if (!isMounted.current) return;
    setPhase('question');
    timer.startQuestion();

    questionSlide.setValue(24);
    questionOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(questionSlide, { toValue: 0, tension: 80, friction: 10, useNativeDriver: true }),
      Animated.timing(questionOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();

    // Focus the input only when *this question* uses numeric-input. Engines
    // that mix formats per question (Mental Math) override on each question.
    const activeInteraction =
      currentQuestionRef.current?.interaction ??
      currentEngineRef.current.meta.interaction;
    if (activeInteraction === 'numeric-input') {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, []);

  // ─── Answer handlers ──────────────────────────────────────────────────────────
  const handleSubmit = useCallback(() => {
    if (phase !== 'question' || userInput.trim() === '') return;
    commitAnswer(currentIndex, userInput);
  }, [phase, userInput, currentIndex]);

  const handleRevealHint = useCallback(() => {
    if (hintRevealed) return;
    hintsUsedRef.current += 1;
    setHintRevealed(true);
  }, [hintRevealed]);

  const handlePickChoice = useCallback((choice: string) => {
    if (phase !== 'question') return;
    commitAnswer(currentIndex, choice);
  }, [phase, currentIndex]);

  const handleTapTile = useCallback((tileIndex: number) => {
    if (phase !== 'question') return;
    const q = currentQuestionRef.current;
    const seqLen = (q?.payload?.sequence as string[] | undefined)?.length ?? 0;
    const tilesForQ = q?.choices ?? [];
    const next = [...seqAnswer, tileIndex];
    setSeqAnswer(next);
    if (next.length >= seqLen) {
      commitAnswer(currentIndex, next.map((idx) => tilesForQ[idx]).join(','));
    }
  }, [phase, currentIndex, seqAnswer]);

  const handleUndoTile = useCallback(() => {
    setSeqAnswer((prev) => prev.slice(0, -1));
  }, []);

  // ─── Commit an answer ────────────────────────────────────────────────────────
  const commitAnswer = useCallback((index: number, rawAnswer: string | null) => {
    const question = currentQuestionRef.current;
    if (!question) return;
    const qEngine = currentEngineRef.current;
    const parTimeMs = currentParTimeRef.current;
    // No time limit — record the true time taken (capped only to keep an
    // accidental "walked away" answer from skewing the speed data).
    const responseTime = Math.min(timer.getQuestionElapsed(), RESPONSE_TIME_CAP_MS);
    const isCorrect = rawAnswer !== null && qEngine.isCorrect(question, rawAnswer);
    if (isCorrect) hapticLight(); else if (rawAnswer !== null) hapticError();

    const newStreak = isCorrect ? streakRef.current + 1 : 0;
    streakRef.current = newStreak;
    if (isMounted.current) {
      setStreak(newStreak);
      setLastIsCorrect(isCorrect);
    }

    if (!isCorrect && rawAnswer !== null) {
      recordMistake({
        exerciseType: qEngine.meta.type,
        difficulty: liveDiffRef.current,
        prompt: question.prompt ?? question.displayText,
        displayText: question.displayText,
        correctAnswer: qEngine.correctAnswerLabel(question),
        userAnswer: qEngine.formatUserAnswer(rawAnswer),
      });
    }

    const points = scoreQuestion(isCorrect, responseTime, parTimeMs, newStreak);

    const result: QuestionResult = {
      question,
      userAnswerLabel: rawAnswer === null ? null : qEngine.formatUserAnswer(rawAnswer),
      correctAnswerLabel: qEngine.correctAnswerLabel(question),
      isCorrect,
      responseTimeMs: responseTime,
      pointsEarned: points,
      parTimeMs,
      difficulty: liveDiffRef.current, // CAT difficulty for this question (before any step)
    };

    const newResults = [...resultsRef.current, result];
    resultsRef.current = newResults;

    // ── Real-time adaptive difficulty (CAT) ──
    // Level-driven sessions hold the chosen tier all the way through. For
    // legacy (workout) sessions we still adapt the *internal* difficulty so
    // generation tracks the player, but we no longer show a "leveled up /
    // eased to easy" banner — surfacing demotions mid-session was the exact
    // thing that made people feel like they were going backwards.
    if (!useVector) {
      recentRef.current = [...recentRef.current, isCorrect];
      const nextDiff = stepWithinSession(liveDiffRef.current, recentRef.current);
      if (nextDiff !== liveDiffRef.current) {
        liveDiffRef.current = nextDiff;
        recentRef.current = [];
      }
    }

    if (isMounted.current) {
      setResults(newResults);
      setRunningScore((s) => s + points);
      setPhase('feedback');
    }

    feedbackOpacity.setValue(0.9);
    Animated.timing(feedbackOpacity, {
      toValue: 0,
      duration: FEEDBACK_MS - 100,
      useNativeDriver: true,
    }).start();

    setTimeout(() => {
      if (!isMounted.current) return;
      if (index + 1 >= totalQuestions) {
        finishGame(newResults);
      } else {
        beginQuestion(index + 1);
      }
    }, FEEDBACK_MS);
  }, [engine, useVector, totalQuestions]);

  // ─── Finish ──────────────────────────────────────────────────────────────────
  const finishGame = useCallback((finalResults: QuestionResult[]) => {
    setPhase('done');
    // Session is labelled by the chosen difficulty; CAT varied it in-session.
    const sessionResult = buildSessionResult(
      finalResults,
      exerciseType,
      difficulty,
      timer.getSessionStartMs(),
      // hintsUsed reflects how many times the player tapped "Show hint"
      // (only meaningful for engines that emit payload.hintLevel === 1).
      // isBossRound is derived from the selected level's spec.
      { level, hintsUsed: hintsUsedRef.current, isBossRound },
    );
    recordExercise(sessionResult);
    // Rich per-question logging for the data-science dataset.
    logSession(sessionResult, source ?? (workoutDate ? 'workout' : 'train'), timer.getSessionStartMs());
    if (workoutDate && workoutExerciseId) {
      markExerciseComplete(workoutDate, workoutExerciseId, sessionResult);
    }
    if (marathon) {
      // Stamp today's date so the Home screen switches the Marathon card
      // from "Take on today's marathon" to "Completed · come back tomorrow".
      useProgressStore.getState().markMarathonDone();
    }
    setTimeout(() => {
      if (isMounted.current) {
        navigation.replace('Results', { sessionResult, workoutDate, workoutExerciseId });
      }
    }, 300);
  }, [exerciseType, difficulty, level, isBossRound, navigation, workoutDate, workoutExerciseId, source, markExerciseComplete, recordExercise, logSession]);

  // ─── Quit ─────────────────────────────────────────────────────────────────────
  // The X button has to be reliable on every platform we ship to. `Alert.alert`
  // is a no-op in React Native Web, so the button used to silently do nothing
  // when the app was opened in a browser (the Expo web build is real). We use
  // window.confirm there and fall back to a direct goBack if neither is
  // available, so the button can never be "stuck".
  const handleQuit = useCallback(() => {
    const proceed = () => {
      studyAnimRef.current?.stop();
      if (studyTimeoutRef.current) clearTimeout(studyTimeoutRef.current);
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('Main');
      }
    };

    if (Platform.OS === 'web') {
      const w = typeof window !== 'undefined' ? window : undefined;
      if (!w || w.confirm('Quit exercise? Your progress will be lost.')) {
        proceed();
      }
      return;
    }

    Alert.alert('Quit Exercise?', 'Your progress will be lost.', [
      { text: 'Keep Going', style: 'cancel' },
      { text: 'Quit', style: 'destructive', onPress: proceed },
    ]);
  }, [navigation]);

  // ─── Derived display values ───────────────────────────────────────────────
  const question = currentQuestion;
  const sequence = (question?.payload?.sequence as string[] | undefined) ?? [];
  const tiles = question?.choices ?? [];
  const studyBarWidth = studyBarAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  // Player-facing tier label and accent. We unified around the level system,
  // so the small badge inside the question screen now always shows the chosen
  // level (or a domain-mix label) instead of the legacy difficulty word. Boss
  // rounds get the warning accent to reinforce the higher-stakes framing.
  const tierBadgeLabel = isBossRound
    ? '👑 Boss'
    : marathon
      ? '🏁 Daily Marathon'
      : levelSpec
        ? `Lv ${level} · ${levelSpec.label}`
        : mix
          ? `${DOMAIN_META[domain].label} mix`
          : engine.meta.title;
  const tierBadgeColor = isBossRound ? Colors.warning : Colors.primary;

  const STROOP_COLORS: Record<string, string> = {
    RED: '#E53E3E', BLUE: '#3182CE', GREEN: '#38A169',
    YELLOW: '#D69E2E', PURPLE: '#805AD5', ORANGE: '#DD6B20',
  };
  const isStroop = currentEngineRef.current?.meta.type === 'stroop';
  const stroopInkColor = isStroop ? STROOP_COLORS[String(question?.payload?.inkColor ?? '')] : undefined;

  const defaultPrompt =
    liveInteraction === 'numeric-input' ? 'What is'
    : liveInteraction === 'multiple-choice' ? 'What comes next?'
    : 'Recall the sequence';
  const promptText = question?.prompt ?? defaultPrompt;
  // Smoother size ramp keyed to text length. The old 3-step ramp (54/38/24)
  // couldn't fit longer prompts like "embargo is to trade as curfew is to …"
  // on narrow screens, so words ran into each other. Combined with
  // `adjustsFontSizeToFit` below, this keeps every question on at most 3 lines
  // with no horizontal clipping.
  const dtLen = question?.displayText?.length ?? 0;
  const qFontSize =
    dtLen > 60 ? 18 :
    dtLen > 40 ? 22 :
    dtLen > 24 ? 28 :
    dtLen > 12 ? 38 :
    54;

  // ─── Countdown screen ────────────────────────────────────────────────────────
  if (phase === 'loading' || phase === 'countdown') {
    const label = phase === 'loading' ? '' : countdownNum === 0 ? 'GO!' : String(countdownNum);
    // Boss rounds get their own colour and label so the player knows this
    // session counts differently from a regular play.
    const screenBg = isBossRound ? Colors.warning : Colors.primary;
    // Countdown pill copy is keyed off the level system — the legacy
    // beginner/easy/medium/hard word never appears here. Sessions launched
    // outside the level ladder (workouts, "domain mix") show their context
    // instead of a fake difficulty.
    const pillCopy = isBossRound
      ? `👑 ${levelSpec?.label ?? 'Boss Round'}`
      : marathon
        ? '🏁 Daily Marathon · all 5 anchors'
        : levelSpec
          ? `Lv ${level} · ${levelSpec.label}`
          : mix
            ? `${DOMAIN_META[domain].label} mix · adapts as you play`
            : `${engine.meta.title} · adapts as you play`;
    return (
      <View style={[styles.fullScreen, { backgroundColor: screenBg }]}>
        <TouchableOpacity style={[styles.quitBtn, { top: insets.top + 16 }]} onPress={handleQuit}>
          <Text style={styles.quitBtnText}>✕</Text>
        </TouchableOpacity>
        {isBossRound && (
          <View style={styles.bossBanner}>
            <Text style={styles.bossBannerText}>👑 BOSS ROUND</Text>
          </View>
        )}
        <Animated.View style={{ transform: [{ scale: countdownScale }], opacity: countdownOpacity }}>
          <Text style={styles.countdownNumber}>{label}</Text>
        </Animated.View>
        <Text style={styles.countdownSub}>
          {phase === 'loading'
            ? 'Get ready…'
            : marathon
              ? 'Daily Marathon'
              : mix
                ? DOMAIN_META[domain].label
                : engine.meta.title}
        </Text>
        <View style={[styles.difficultyPill, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
          <Text style={styles.difficultyPillText}>{pillCopy}</Text>
        </View>
      </View>
    );
  }

  if (phase === 'done') {
    return <View style={[styles.fullScreen, { backgroundColor: Colors.background }]} />;
  }

  // ─── Question / feedback / study screen ──────────────────────────────────────
  const correctCount = results.filter((r) => r.isCorrect).length;
  const isStudy = phase === 'study';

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
            {Array.from({ length: totalQuestions }).map((_, i) => (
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

          <View style={styles.topBarRight}>
            {isBossRound && (
              <View style={styles.bossChip}>
                <Text style={styles.bossChipText}>👑 BOSS</Text>
              </View>
            )}
            <View style={styles.scoreChip}>
              <Text style={styles.scoreChipText}>⚡ {runningScore}</Text>
            </View>
          </View>
        </View>

        {/* Study countdown bar — only while memorising a sequence */}
        {isStudy && (
          <View style={styles.timerTrack}>
            <Animated.View
              style={[styles.timerFill, { width: studyBarWidth, backgroundColor: Colors.accent }]}
            />
          </View>
        )}

        {isStudy ? (
          <View style={styles.questionArea}>
            <Text style={styles.studyLabel}>🧠 Memorize the sequence</Text>
            <View style={styles.studyRow}>
              {sequence.map((s, i) => (
                <View key={i} style={styles.studySymbolWrap}>
                  <Text style={styles.studySymbol}>{s}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.studyHint}>Tap them back in order next</Text>
          </View>
        ) : (
          <>
            <View style={styles.questionArea}>
              <View style={styles.metaRow}>
                <Text style={styles.questionCounter}>
                  {currentIndex + 1} / {totalQuestions}
                </Text>
                {streak >= 2 && (
                  <View style={styles.streakBadge}>
                    <Text style={styles.streakText}>🔥 {streak} streak</Text>
                  </View>
                )}
                {/* Tier label: prefer the player-chosen level (e.g.
                    "Lv 1 · Apprentice"). Falls back to the engine title when a
                    legacy session has no level. We never surface the internal
                    beginner/easy/medium/hard enum here — that would just
                    contradict the level the player already picked. */}
                <View style={[styles.difficultyBadgeSmall, { backgroundColor: `${tierBadgeColor}20` }]}>
                  <Text style={[styles.difficultyBadgeText, { color: tierBadgeColor }]}>
                    {tierBadgeLabel}
                  </Text>
                </View>
              </View>

              <Stopwatch
                getElapsed={timer.getQuestionElapsed}
                running={phase === 'question'}
                resetKey={currentIndex}
              />

              <Text style={styles.prompt} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {promptText}
              </Text>

              {liveInteraction === 'sequence-recall' ? (
                <View style={styles.slotsRow}>
                  {sequence.map((_, k) => (
                    <View key={k} style={styles.slot}>
                      <Text style={styles.slotText}>
                        {k < seqAnswer.length ? tiles[seqAnswer[k]] : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Animated.Text
                  // adjustsFontSizeToFit + numberOfLines is the React Native
                  // way to guarantee text won't run off the side or land on
                  // top of the answer area. minimumFontScale lets it shrink
                  // ~50% for unusually long display text.
                  adjustsFontSizeToFit
                  numberOfLines={3}
                  minimumFontScale={0.5}
                  style={[
                    styles.questionText,
                    { fontSize: isStroop ? 64 : qFontSize },
                    // Letter spacing only tightens nicely on large numerals.
                    // For long word-based prompts we drop it back to 0 so
                    // characters don't visually overlap.
                    dtLen > 12 ? { letterSpacing: 0 } : undefined,
                    stroopInkColor ? { color: stroopInkColor, fontWeight: '900' } : undefined,
                    { opacity: questionOpacity, transform: [{ translateY: questionSlide }] },
                  ]}
                >
                  {/* For numeric-input questions the screen historically tacks
                      " = ?" onto the expression (e.g. "5 + 4 = ?"). Word
                      problems already end with a question or full stop, so
                      the suffix would read like "…find 6 more. = ?". We skip
                      the suffix when the prompt is a sentence (ends with
                      .!?). */}
                  {liveInteraction === 'numeric-input' && !/[.!?]$/.test((question?.displayText ?? '').trim())
                    ? `${question?.displayText} = ?`
                    : question?.displayText}
                </Animated.Text>
              )}

              {/* On-demand hint for engines that emit payload.hintLevel === 1.
                  Generic — any future engine with a `hint` field gets it free. */}
              {liveInteraction === 'multiple-choice' && question?.payload?.hintLevel === 1 && (
                hintRevealed ? (
                  <Text style={styles.hintRevealed} numberOfLines={3}>
                    💡 {String(question.payload?.hint ?? '')}
                  </Text>
                ) : (
                  <TouchableOpacity
                    style={styles.hintButton}
                    onPress={handleRevealHint}
                    activeOpacity={0.75}
                    disabled={phase !== 'question'}
                  >
                    <Text style={styles.hintButtonText}>💡 Show hint</Text>
                  </TouchableOpacity>
                )
              )}

              <Text style={styles.correctCount}>✓ {correctCount} correct</Text>
            </View>

            <View style={styles.answerArea}>
              {liveInteraction === 'numeric-input' && (
                <>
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
                </>
              )}

              {liveInteraction === 'multiple-choice' && (
                <ChoiceAnswer
                  choices={question?.choices ?? []}
                  onPick={handlePickChoice}
                  disabled={phase !== 'question'}
                />
              )}

              {liveInteraction === 'sequence-recall' && (
                <SequenceTiles
                  tiles={tiles}
                  usedIndices={seqAnswer}
                  onTap={handleTapTile}
                  onUndo={handleUndoTile}
                  disabled={phase !== 'question'}
                />
              )}
            </View>
          </>
        )}

        {/* Feedback overlay */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.feedbackOverlay,
            {
              opacity: feedbackOpacity,
              backgroundColor: lastIsCorrect ? `${Colors.success}22` : `${Colors.error}22`,
            },
          ]}
        >
          <Text style={styles.feedbackIcon}>{lastIsCorrect ? '✓' : '✗'}</Text>
          {!lastIsCorrect && question && (
            <Text style={styles.feedbackCorrect}>
              Answer: {currentEngineRef.current.correctAnswerLabel(question)}
            </Text>
          )}
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fullScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm },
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
  countdownNumber: { fontSize: 120, fontWeight: FontWeight.extrabold, color: Colors.white, lineHeight: 130 },
  countdownSub: { fontSize: FontSize.lg, color: 'rgba(255,255,255,0.75)' },
  difficultyPill: { marginTop: Spacing.lg, paddingHorizontal: 16, paddingVertical: 8, borderRadius: Radius.full },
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
  scoreChip: { backgroundColor: Colors.primaryLight, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.full },
  scoreChipText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.primary },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bossChip: {
    backgroundColor: '#FFF4E0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.warning,
  },
  bossChipText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.warning },
  bossBanner: {
    position: 'absolute',
    top: 90,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  bossBannerText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.extrabold,
    color: Colors.white,
    letterSpacing: 1,
  },
  timerTrack: { height: 5, backgroundColor: Colors.border, overflow: 'hidden' },
  timerFill: { height: 5 },
  questionArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    // The previous `xl` horizontal padding left only ~280px for the question
    // text on narrow phones, which caused multi-word prompts to overlap. `md`
    // gives the autoshrinker enough room to keep words on a single line.
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md },
  questionCounter: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textSecondary },
  streakBadge: { backgroundColor: '#FFF4E0', paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  streakText: { fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: Colors.warning },
  difficultyBadgeSmall: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  difficultyBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  stopwatch: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textMuted,
    marginBottom: Spacing.xs,
  },
  prompt: { fontSize: FontSize.lg, color: Colors.textSecondary, fontWeight: FontWeight.medium },
  questionText: {
    fontSize: 54,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    letterSpacing: -1,
    textAlign: 'center',
    // Fill the available width so the autoshrinker has the full container
    // to work with rather than collapsing around the longest word.
    alignSelf: 'stretch',
  },
  correctCount: { fontSize: FontSize.sm, color: Colors.textMuted, marginTop: Spacing.sm },
  hintButton: {
    alignSelf: 'center',
    marginTop: Spacing.sm,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hintButtonText: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.primary },
  hintRevealed: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  slotsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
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
  answerArea: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl, gap: Spacing.md },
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
  submitBtnText: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.white },
  feedbackOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackIcon: { fontSize: 72, color: Colors.text },
  feedbackCorrect: { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.text, marginTop: Spacing.sm },
});
