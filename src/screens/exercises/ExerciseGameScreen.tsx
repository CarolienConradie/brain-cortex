import React, { useState, useEffect, useRef } from 'react';
import {
  BackHandler,
  View,
  Text,
  TextInput,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { timing, spring } from '../../utils/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { GamePhase, QuestionResult, RootStackParamList, SessionResult } from '../../types';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../constants/theme';
import { AskedQuestion, currentStreak } from './session';
import { openSession, recordAbandon, recordAnswer, recordFinish, recordStart } from './sessionStores';
import { DOMAIN_META } from '../../constants/domains';
import { useGameTimer } from '../../hooks/useGameTimer';
import { hapticLight, hapticError } from '../../utils/haptics';
import { playSound, preloadSounds } from '../../utils/sound';
import ChoiceAnswer from './interactions/ChoiceAnswer';
import RecallSlots from './interactions/RecallSlots';
import SequenceTiles from './interactions/SequenceTiles';
import UfovAnswer from './interactions/UfovAnswer';
import { MemoryStudy, UfovStudy } from './interactions/StudyPhase';
import { Stopwatch } from './components/Stopwatch';
import QuitModal from './components/QuitModal';

type Props = NativeStackScreenProps<RootStackParamList, 'ExerciseGame'>;

const FEEDBACK_MS = 900;
const COUNTDOWN_START = 3;
/** Side of the square UFOV display. Fixed so eccentricity means the same
 *  thing on every device, a peripheral target that drifts closer on a small
 *  screen would quietly make the exercise easier there. */
const UFOV_SIZE = 300;

/**
 * Plays a session: draws its questions, times the answers and runs the
 * animations between them. What to ask and what an answer is worth is the
 * session's business, and saving it is sessionStores'.
 */
export default function ExerciseGameScreen({ navigation, route }: Props) {
  const { session: spec, assigned } = route.params;
  const insets = useSafeAreaInsets();
  const timer = useGameTimer();
  // Opened once. Nothing the player's stores do may change a running session.
  const [session] = useState(() => openSession(spec));
  const { engine, level, levelSpec, isBossRound, total } = session;

  // ─── What's on screen ───────────────────────────────────────────────────────
  const [phase, setPhase] = useState<GamePhase>('loading');
  const [countdownNum, setCountdownNum] = useState<number>(COUNTDOWN_START);
  const [asked, setAsked] = useState<AskedQuestion | null>(null);
  const [results, setResults] = useState<readonly QuestionResult[]>([]);
  const [userInput, setUserInput] = useState('');
  const [seqAnswer, setSeqAnswer] = useState<number[]>([]);
  /** Whether the current question's on-demand hint (hintLevel === 1) is
   *  already revealed. Reset per question. */
  const [hintRevealed, setHintRevealed] = useState(false);
  const [showQuitModal, setShowQuitModal] = useState(false);

  // Refs, for the timers and the back button to read
  /** The saved result, from the moment the last answer lands. */
  const savedRef = useRef<SessionResult | null>(null);
  const leftRef = useRef(false);
  const inputRef = useRef<TextInput>(null);
  const isMounted = useRef(true);
  const studyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const animateCountdownNumber = () => {
    countdownScale.setValue(0.4);
    countdownOpacity.setValue(0);
    Animated.parallel([
      spring(countdownScale, { toValue: 1, tension: 120, friction: 6, useNativeDriver: true }),
      timing(countdownOpacity, { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
  };

  const beginCountdown = () => {
    timer.startSession();
    recordStart(session);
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
        askNext();
      } else {
        setCountdownNum(n);
        animateCountdownNumber();
        playSound(n === 0 ? 'countdown' : 'tick');
      }
    }, 1000);
  };

  // ─── Ask, study, recall ──────────────────────────────────────────────────────
  const askNext = () => {
    if (!isMounted.current) return;
    const next = session.ask();
    if (!next) {
      setPhase('done');
      setTimeout(showResults, 300);
      return;
    }
    setAsked(next);
    setUserInput('');
    setSeqAnswer([]);
    setHintRevealed(false);
    if (next.studyMs) beginStudy(next, next.studyMs);
    else beginRecall(next);
  };

  // Memory shows its symbols, Wide Vision runs its fixation → flash → mask.
  const beginStudy = (next: AskedQuestion, studyMs: number) => {
    setPhase('study');
    studyBarAnim.setValue(1);
    const anim = timing(studyBarAnim, { toValue: 0, duration: studyMs, useNativeDriver: false });
    studyAnimRef.current = anim;
    anim.start();
    studyTimeoutRef.current = setTimeout(() => beginRecall(next), studyMs);
  };

  const beginRecall = (next: AskedQuestion) => {
    if (!isMounted.current) return;
    setPhase('question');
    timer.startQuestion();

    questionSlide.setValue(24);
    questionOpacity.setValue(0);
    Animated.parallel([
      spring(questionSlide, { toValue: 0, tension: 80, friction: 10, useNativeDriver: true }),
      timing(questionOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();

    if (next.view.interaction === 'numeric-input') {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  };

  // ─── Answers ─────────────────────────────────────────────────────────────────
  const handleAnswer = (rawAnswer: string) => {
    if (phase !== 'question') return;
    const answered = session.answer(rawAnswer, timer.getQuestionElapsed());
    if (!answered) return;
    recordAnswer(answered);
    // Saved with the last answer. It used to wait for the flash below, so
    // leaving in that second lost a session that had been played to the end.
    if (session.finished) {
      savedRef.current = recordFinish(session, {
        startedAtMs: timer.getSessionStartMs(),
        assigned,
      });
    }

    if (answered.result.isCorrect) { hapticLight(); playSound('correct'); }
    else { hapticError(); playSound('wrong'); }
    setResults(session.results);
    setPhase('feedback');
    feedbackOpacity.setValue(0.9);
    timing(feedbackOpacity, {
      toValue: 0,
      duration: FEEDBACK_MS - 100,
      useNativeDriver: true,
    }).start();
    setTimeout(askNext, FEEDBACK_MS);
  };

  const handleSubmit = () => {
    if (userInput.trim() !== '') handleAnswer(userInput);
  };

  const handleRevealHint = () => {
    session.revealHint();
    setHintRevealed(true);
  };

  const handleTapTile = (tileIndex: number) => {
    if (phase !== 'question') return;
    const next = [...seqAnswer, tileIndex];
    setSeqAnswer(next);
    if (next.length >= sequence.length) handleAnswer(next.map((i) => tiles[i]).join(','));
  };

  const handleUndoTile = () => setSeqAnswer((prev) => prev.slice(0, -1));

  // ─── Leaving ─────────────────────────────────────────────────────────────────
  const showResults = () => {
    const sessionResult = savedRef.current;
    if (!sessionResult || !isMounted.current || leftRef.current) return;
    leftRef.current = true;
    navigation.replace('Results', { sessionResult, workoutDate: assigned?.date });
  };

  /** Every way out goes through here. Once it's saved there's nothing to lose,
   *  so the way out is the results. */
  const handleLeave = () => {
    if (savedRef.current) showResults();
    else setShowQuitModal(true);
  };

  // Android's back button would otherwise leave without asking.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleLeave();
      return true;
    });
    return () => sub.remove();
  }, []);

  const handleQuit = () => {
    setShowQuitModal(false);
    recordAbandon(session);
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Main');
    }
  };

  // ─── Derived display values ───────────────────────────────────────────────
  const { domain } = engine.meta;
  const question = asked?.question;
  const view = asked?.view;
  const lastResult = results.at(-1);
  const streak = currentStreak(results);
  const sequence = (question?.payload?.sequence as string[] | undefined) ?? [];
  // Levels that opt into colour coding ship a symbol → colour map so the
  // shapes carry a redundant visual cue (see the memory engine's SHAPE_COLORS).
  const symbolColors = question?.payload?.symbolColors as Record<string, string> | undefined;

  // Useful Field of View trial data. The display sequences fixation → flash →
  // mask itself; the screen just gives it the payload and a size.
  const isUfov = view?.interaction === 'ufov';
  const ufovPeripheral = (question?.payload?.peripheral ?? null) as number | null;
  const tiles = question?.choices ?? [];
  const studyBarWidth = studyBarAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  // What's being played, in the player's words. Never the internal
  // beginner/easy/medium/hard tier, which would only contradict the level.
  const isMarathon = spec.kind === 'marathon';
  const levelLabel = levelSpec ? `Lv ${level} · ${levelSpec.label}` : engine.meta.title;
  const sessionTitle = isMarathon
    ? 'Daily Marathon'
    : spec.kind === 'mix' ? DOMAIN_META[domain].label : engine.meta.title;
  const tierBadgeLabel = isBossRound
    ? '👑 Boss'
    : isMarathon
      ? '🏁 Daily Marathon'
      // The other exercises in a Mix are asked at their own level, so theirs
      // is the one to show.
      : asked && asked.engine !== engine
        ? `Lv ${asked.level} · ${asked.engine.meta.title}`
        : levelLabel;
  const tierBadgeColor = isBossRound ? Colors.warningText : Colors.primaryText;

  const drawPhase = () => {
    // ─── Countdown screen ────────────────────────────────────────────────────────
    if (phase === 'loading' || phase === 'countdown') {
      const label = phase === 'loading' ? '' : countdownNum === 0 ? 'GO!' : String(countdownNum);
      // Boss rounds get their own colour and label so the player knows this
      // session counts differently from a regular play.
      const screenBg = isBossRound ? Colors.warningStrong : Colors.primary;
      const pillCopy = isBossRound
        ? `👑 ${levelSpec?.label ?? 'Boss Round'}`
        : isMarathon
          ? '🏁 Daily Marathon · all 5 anchors'
          : levelLabel;
      return (
        <View style={[styles.fullScreen, { backgroundColor: screenBg }]}>
          <TouchableOpacity style={[styles.quitBtn, { top: insets.top + 16 }]} onPress={handleLeave}
            accessibilityRole="button"
            accessibilityLabel="Quit this session">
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
            {phase === 'loading' ? 'Get ready…' : sessionTitle}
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
    const score = results.reduce((sum, r) => sum + r.pointsEarned, 0);
    const isStudy = phase === 'study';

    return (
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.flex, { backgroundColor: Colors.background }]}>
          {/* Top bar */}
          <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
            <TouchableOpacity style={styles.quitBtnDark} onPress={handleLeave}
              accessibilityRole="button"
              accessibilityLabel="Quit this session">
              <Text style={styles.quitBtnDarkText}>✕</Text>
            </TouchableOpacity>

            <View style={styles.progressDots}>
              {Array.from({ length: total }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    i < results.length
                      ? results[i].isCorrect
                        ? styles.dotCorrect
                        : styles.dotWrong
                      : i === asked?.index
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
                <Text style={styles.scoreChipText}>⚡ {score}</Text>
              </View>
            </View>
          </View>

          {/* Study countdown bar, only while memorising a sequence. A UFOV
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
            <UfovStudy
              centre={String(question?.payload?.centre ?? 'car')}
              peripheral={ufovPeripheral}
              eccentricity={Number(question?.payload?.eccentricity ?? 0.55)}
              distractors={(question?.payload?.distractors ?? []) as never}
              exposureMs={Number(question?.payload?.exposureMs ?? 300)}
              size={UFOV_SIZE}
            />
          ) : isStudy ? (
            <MemoryStudy sequence={sequence} symbolColors={symbolColors} />
          ) : (
            <>
              <View style={styles.questionArea}>
                <View style={styles.metaRow}>
                  <Text style={styles.questionCounter}>
                    {(asked?.index ?? 0) + 1} / {total}
                  </Text>
                  {streak >= 2 && (
                    <View style={styles.streakBadge}>
                      <Text style={styles.streakText}>🔥 {streak} streak</Text>
                    </View>
                  )}
                  <View style={[styles.difficultyBadgeSmall, { backgroundColor: `${tierBadgeColor}20` }]}>
                    <Text style={[styles.difficultyBadgeText, { color: tierBadgeColor }]}>
                      {tierBadgeLabel}
                    </Text>
                  </View>
                </View>

                <Stopwatch
                  getElapsed={timer.getQuestionElapsed}
                  running={phase === 'question'}
                  resetKey={asked?.index ?? 0}
                />

                <Text style={styles.prompt} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {view?.prompt}
                </Text>

                {view?.interaction === 'sequence-recall' ? (
                  <RecallSlots
                    length={sequence.length}
                    filled={seqAnswer.map((i) => tiles[i])}
                    symbolColors={symbolColors}
                  />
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
                      view?.bodyStyle,
                      { opacity: questionOpacity, transform: [{ translateY: questionSlide }] },
                    ]}
                  >
                    {view?.body}
                  </Animated.Text>
                )}

                {/* On-demand hint for engines that emit payload.hintLevel === 1.
                    Generic, any future engine with a `hint` field gets it free. */}
                {view?.interaction === 'multiple-choice' && question?.payload?.hintLevel === 1 && (
                  hintRevealed ? (
                    <Text style={styles.hintRevealed} numberOfLines={3}>
                      💡 {String(question.payload?.hint ?? '')}
                    </Text>
                  ) : (
                    <TouchableOpacity
                      style={styles.hintButton}
                      onPress={handleRevealHint}
                      accessibilityRole="button"
                      accessibilityLabel="Show a hint for this question"
                      accessibilityState={{ disabled: phase !== 'question' }}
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
                {view?.interaction === 'numeric-input' && (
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
                      accessibilityRole="button"
                      accessibilityLabel="Submit your answer"
                      accessibilityState={{ disabled: !userInput.trim() || phase !== 'question' }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.submitBtnText}>Submit →</Text>
                    </TouchableOpacity>
                  </>
                )}

                {view?.interaction === 'multiple-choice' && (
                  <ChoiceAnswer
                    choices={question?.choices ?? []}
                    onPick={handleAnswer}
                    disabled={phase !== 'question'}
                  />
                )}

                {isUfov && (
                  <UfovAnswer
                    askPeripheral={ufovPeripheral != null}
                    onAnswer={handleAnswer}
                    disabled={phase !== 'question'}
                  />
                )}

                {view?.interaction === 'sequence-recall' && (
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
                backgroundColor: lastResult?.isCorrect ? `${Colors.success}22` : `${Colors.error}22`,
              },
            ]}
          >
            <Text style={styles.feedbackIcon}>{lastResult?.isCorrect ? '✓' : '✗'}</Text>
            {lastResult && !lastResult.isCorrect && (
              <Text style={styles.feedbackCorrect}>
                Answer: {lastResult.correctAnswerLabel}
              </Text>
            )}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    );
  };

  return (
    <View style={styles.flex}>
      {drawPhase()}
      {/* Outside the phases, so asking to leave works in the countdown too and
          the question isn't closed and reopened when the first one appears. */}
      <QuitModal
        visible={showQuitModal}
        onKeepGoing={() => setShowQuitModal(false)}
        onQuit={handleQuit}
      />
    </View>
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
  countdownSub: { fontSize: FontSize.lg, color: 'rgba(255,255,255,0.9)' },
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
  // Dots share whatever width the bar has left, capped at their natural size,
  // so a 20-question Marathon or a 15-question boss round still fits a phone.
  progressDots: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    marginHorizontal: Spacing.sm,
  },
  dot: { flex: 1, maxWidth: 20, height: 6, borderRadius: 3 },
  dotPending: { backgroundColor: Colors.border },
  dotActive: { backgroundColor: Colors.primary, maxWidth: 24 },
  dotCorrect: { backgroundColor: Colors.success },
  dotWrong: { backgroundColor: Colors.error },
  scoreChip: { backgroundColor: Colors.primaryLight, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.full },
  scoreChipText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.primaryText },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bossChip: {
    backgroundColor: Colors.warningLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.warning,
  },
  bossChipText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.warningText },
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
  streakBadge: { backgroundColor: Colors.warningLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  streakText: { fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: Colors.warningText },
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
  hintButtonText: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.primaryText },
  hintRevealed: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontStyle: 'italic',
    textAlign: 'center',
  },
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
