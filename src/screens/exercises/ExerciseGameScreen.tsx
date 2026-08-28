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
import { adaptiveVectorFor, stepIntensity } from '../../utils/adaptiveDifficulty';
import { useCalibrationStore } from '../../store/calibrationStore';
import { getProgression } from '../../utils/engines/progressions';
import { ExerciseEngine } from '../../utils/engines';

import {
  getEngine,
  getQuestionCount,
  resolveEnginePool,
  resolveLevelSpec,
  resolveQuestionVector,
  generateNonDuplicateQuestion,
} from './gameSetup';
import { DOMAIN_META } from '../../constants/domains';
import { track } from '../../services/analytics';
import { useGameTimer } from '../../hooks/useGameTimer';
import { useWorkoutStore } from '../../store/workoutStore';
import { useProgressStore } from '../../store/progressStore';
import { useEventLogStore } from '../../store/eventLogStore';
import { useMistakeStore } from '../../store/mistakeStore';
import { useFactMasteryStore } from '../../store/factMasteryStore';
import { recordOutcome } from '../../utils/engines/recentItems';
import { hapticLight, hapticError } from '../../utils/haptics';
import { playSound, preloadSounds } from '../../utils/sound';
import ChoiceAnswer from './interactions/ChoiceAnswer';
import SequenceTiles from './interactions/SequenceTiles';
import UfovDisplay from './interactions/UfovDisplay';
import UfovAnswer from './interactions/UfovAnswer';
import { Stopwatch } from './components/Stopwatch';
import QuitModal from './components/QuitModal';

type Props = NativeStackScreenProps<RootStackParamList, 'ExerciseGame'>;

const FEEDBACK_MS = 900;
const COUNTDOWN_START = 3;
const RESPONSE_TIME_CAP_MS = 60_000; // data hygiene: ignore "walked away" outliers
/** Side of the square UFOV display. Fixed so eccentricity means the same
 *  thing on every device — a peripheral target that drifts closer on a small
 *  screen would quietly make the exercise easier there. */
const UFOV_SIZE = 300;

export default function ExerciseGameScreen({ navigation, route }: Props) {
  const { difficulty, exerciseType, workoutDate, workoutExerciseId, source, mix, level, marathon, marathonLevels } = route.params;
  const markExerciseComplete = useWorkoutStore((s) => s.markExerciseComplete);
  const recordExercise = useProgressStore((s) => s.recordExercise);
  const logSession = useEventLogStore((s) => s.logSession);
  const recordMistake = useMistakeStore((s) => s.recordMistake);
  const recordFactAttempt = useFactMasteryStore((s) => s.recordAttempt);
  const insets = useSafeAreaInsets();
  const timer = useGameTimer();

  // ─── Engine(s) ────────────────────────────────────────────────────────────────
  const engine = useMemo(() => getEngine(exerciseType), [exerciseType]);
  const domain = engine.meta.domain;
  const enginePool = useMemo<ExerciseEngine[]>(
    () => resolveEnginePool({ primary: engine, marathon, mix }),
    [engine, marathon, mix]
  );

  // Level-driven session: resolve the level spec once. The engine reads the
  // vector knobs; the screen reads isBoss for SessionResult. When the player
  // launched from a workout or the legacy difficulty buttons, `level` is
  // undefined and engines fall back to the Difficulty-keyed defaults.
  const { spec: levelSpec, vector: levelVector, isBoss: isBossRound } = useMemo(
    () => resolveLevelSpec({ exerciseType, level }),
    [exerciseType, level]
  );
  const useVector = levelVector != null;

  // ── Difficulty sweet spot ──
  // Hold the player near 85% correct — the training accuracy that maximises
  // rate of learning (Wilson et al., 2019). `intensity` is where they sit
  // inside the chosen level; it rides a weighted staircase during the session
  // and is remembered between them. See utils/adaptiveDifficulty.
  const getCalibration = useCalibrationStore((s) => s.get);
  const recordCalibration = useCalibrationStore((s) => s.record);
  const progression = useMemo(() => getProgression(exerciseType), [exerciseType]);
  const calibrationAtStart = useMemo(
    () => (level == null ? null : getCalibration(exerciseType, level)),
    // Read once per session — this must not change underneath a running game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exerciseType, level],
  );
  const intensityRef = useRef(calibrationAtStart?.intensity ?? 0);
  // Questions answered at this level before today. Sets the staircase step
  // size: big steps while we're still finding the player's band.
  const trialsRef = useRef(calibrationAtStart?.trials ?? 0);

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
  const [showQuitModal, setShowQuitModal] = useState(false);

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
    preloadSounds();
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
    track({
      type: 'session_start',
      exerciseType,
      domain,
      difficulty,
      level,
      isBoss: isBossRound,
      source,
    });
    setPhase('countdown');
    let n = COUNTDOWN_START;
    setCountdownNum(n);
    animateCountdownNumber();
    playSound('tick');

    const interval = setInterval(() => {
      if (!isMounted.current) { clearInterval(interval); return; }
      n--;
      if (n < 0) {
        clearInterval(interval);
        beginQuestion(0);
      } else {
        setCountdownNum(n);
        animateCountdownNumber();
        playSound(n === 0 ? 'countdown' : 'tick');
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
    // The chosen level, nudged by how the player is doing right now. Marathon
    // mode keeps each engine on its own level vector untouched.
    const tunedVector = marathon
      ? levelVector
      : adaptiveVectorFor({ progression, level, intensity: intensityRef.current }) ?? levelVector;
    const vectorForCall = resolveQuestionVector({
      qEngine,
      primaryEngine: engine,
      levelVector: tunedVector,
      marathon,
      marathonLevels,
    });
    const { question: q, key } = generateNonDuplicateQuestion({
      qEngine,
      difficulty: diff,
      vector: vectorForCall,
      lastKey: lastKeyRef.current,
    });
    lastKeyRef.current = key;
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
    // Any interaction that declares a study duration gets a study phase —
    // memory sequences show their symbols, UFOV runs its fixation → flash →
    // mask sequence.
    if (studyMs && (questionInteraction === 'sequence-recall' || questionInteraction === 'ufov')) {
      beginStudy(index, studyMs, q);
    } else {
      beginRecall(index);
    }
  }, [enginePool, engine, levelVector, progression, level, marathon]);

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
    if (isCorrect) { hapticLight(); playSound('correct'); } else if (rawAnswer !== null) { hapticError(); playSound('wrong'); }

    const newStreak = isCorrect ? streakRef.current + 1 : 0;
    streakRef.current = newStreak;
    if (isMounted.current) {
      setStreak(newStreak);
      setLastIsCorrect(isCorrect);
    }

    // Times Tables tags each question with the fact it drew, so the 12 x 12
    // mastery grid updates from the same answer the score comes from.
    const factKey = question.payload?.factKey;
    if (typeof factKey === 'string' && rawAnswer !== null) {
      recordFactAttempt(factKey, isCorrect, responseTime);
    }

    // Bank-backed engines (spelling, vocabulary, analogies, sentence-fix) tag
    // each question with the item it drew, so a missed word comes back on an
    // expanding schedule instead of waiting for chance to surface it again.
    const reviewBucket = question.payload?.reviewBucket;
    const reviewKey = question.payload?.reviewKey;
    if (typeof reviewBucket === 'string' && typeof reviewKey === 'string' && rawAnswer !== null) {
      recordOutcome(reviewBucket, reviewKey, isCorrect);
    }

    if (!isCorrect && rawAnswer !== null) {
      recordMistake({
        // Carried through so a later review in the Mistakes screen can update
        // this item's spaced schedule too.
        reviewBucket: typeof reviewBucket === 'string' ? reviewBucket : undefined,
        reviewKey: typeof reviewKey === 'string' ? reviewKey : undefined,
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
      // The rotating pool means this is not necessarily the session's type.
      exerciseType: qEngine.meta.type,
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

    track({
      type: 'question_answered',
      exerciseType: qEngine.meta.type,
      level,
      correct: isCorrect,
      responseMs: responseTime,
      questionIndex: index,
    });

    // ── Difficulty sweet spot: one staircase step per answer ──
    // Runs for level-driven sessions, which is the main path. Correct nudges
    // the load up a little; a miss eases it back ~5.7x as far, which is the
    // ratio that converges on 85% accuracy.
    if (useVector && !marathon && rawAnswer !== null) {
      intensityRef.current = stepIntensity(intensityRef.current, isCorrect, trialsRef.current);
      trialsRef.current += 1;
    }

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
  }, [engine, useVector, totalQuestions, marathon]);

  // ─── Finish ──────────────────────────────────────────────────────────────────
  const finishGame = useCallback((finalResults: QuestionResult[]) => {
    setPhase('done');
    // Remember where this player settled, so the next session starts pitched
    // at their level rather than at a generic guess.
    if (useVector && !marathon && level != null) {
      recordCalibration(exerciseType, level, {
        intensity: intensityRef.current,
        questionsAnswered: finalResults.length,
      });
    }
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
    logSession(
      sessionResult,
      source ?? (workoutDate ? 'workout' : 'train'),
      timer.getSessionStartMs(),
      // Where the staircase settled — two sessions at "level 5" aren't
      // comparable without it.
      useVector && !marathon ? intensityRef.current : undefined,
    );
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
  const handleQuit = useCallback(() => {
    studyAnimRef.current?.stop();
    if (studyTimeoutRef.current) clearTimeout(studyTimeoutRef.current);
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Main');
    }
  }, [navigation]);

  // ─── Derived display values ───────────────────────────────────────────────
  const question = currentQuestion;
  const sequence = (question?.payload?.sequence as string[] | undefined) ?? [];
  // Levels that opt into colour coding ship a symbol → colour map so the
  // shapes carry a redundant visual cue (see the memory engine's SHAPE_COLORS).
  const symbolColors = question?.payload?.symbolColors as Record<string, string> | undefined;

  // Useful Field of View trial data. The display sequences fixation → flash →
  // mask itself; the screen just gives it the payload and a size.
  const isUfov = liveInteraction === 'ufov';
  const ufovPeripheral = (question?.payload?.peripheral ?? null) as number | null;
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
        <TouchableOpacity style={[styles.quitBtn, { top: insets.top + 16 }]} onPress={() => setShowQuitModal(true)}>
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
          <TouchableOpacity style={styles.quitBtnDark} onPress={() => setShowQuitModal(true)}>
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

        {/* Study countdown bar — only while memorising a sequence. A UFOV
            trial is over in a couple of hundred milliseconds, so a countdown
            there would be pure distraction (and a cue to when the flash lands). */}
        {isStudy && !isUfov && (
          <View style={styles.timerTrack}>
            <Animated.View
              style={[styles.timerFill, { width: studyBarWidth, backgroundColor: Colors.accent }]}
            />
          </View>
        )}

        {isStudy && isUfov ? (
          <View style={styles.questionArea}>
            <Text style={styles.studyLabel}>👁️ Eyes on the cross</Text>
            <UfovDisplay
              centre={String(question?.payload?.centre ?? 'car')}
              peripheral={ufovPeripheral}
              eccentricity={Number(question?.payload?.eccentricity ?? 0.55)}
              distractors={(question?.payload?.distractors ?? []) as never}
              exposureMs={Number(question?.payload?.exposureMs ?? 300)}
              size={UFOV_SIZE}
            />
            <Text style={styles.studyHint}>Don't look around — let it come to you</Text>
          </View>
        ) : isStudy ? (
          <View style={styles.questionArea}>
            <Text style={styles.studyLabel}>🧠 Memorize the sequence</Text>
            <View style={styles.studyRow}>
              {sequence.map((s, i) => (
                <View key={i} style={styles.studySymbolWrap}>
                  <Text
                    style={[styles.studySymbol, symbolColors?.[s] ? { color: symbolColors[s] } : null]}
                  >
                    {s}
                  </Text>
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
                  {sequence.map((_, k) => {
                    const filled = k < seqAnswer.length ? tiles[seqAnswer[k]] : '';
                    return (
                      <View key={k} style={styles.slot}>
                        <Text
                          style={[
                            styles.slotText,
                            filled && symbolColors?.[filled] ? { color: symbolColors[filled] } : null,
                          ]}
                        >
                          {filled}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : isUfov ? null : (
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

              {isUfov && (
                <UfovAnswer
                  askPeripheral={ufovPeripheral != null}
                  onAnswer={(a) => commitAnswer(currentIndex, a)}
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
                  symbolColors={symbolColors}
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
      <QuitModal
        visible={showQuitModal}
        onKeepGoing={() => setShowQuitModal(false)}
        onQuit={() => {
          setShowQuitModal(false);
          handleQuit();
        }}
      />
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
