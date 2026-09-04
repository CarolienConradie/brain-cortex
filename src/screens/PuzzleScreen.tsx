import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { Colors, FontSize, FontWeight, Spacing, Radius } from '../constants/theme';
import { useProgressStore } from '../store/progressStore';
import { useEventLogStore } from '../store/eventLogStore';
import { getTodayDateStr } from '../utils/workoutScheduler';
import {
  generateDailyPuzzle,
  DailyPuzzleData,
  NumberCrossPuzzle,
  AnagramPuzzle,
  LogicPuzzle,
  PUZZLE_TIME_MS,
  PUZZLE_XP_REWARD,
} from '../utils/puzzleGenerator';
import PrimaryButton from '../components/PrimaryButton';

type Props = NativeStackScreenProps<RootStackParamList, 'Puzzle'>;
type Phase = 'intro' | 'playing' | 'done';

/* Each generated puzzle carries its own name, icon and one-liner. Six of the
   eight kinds render through the same logic UI but are entirely different
   sorts of thinking, so labelling them by UI family would have shown "Logic
   Puzzle" three days out of four. */

export default function PuzzleScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const solveDailyPuzzle = useProgressStore((s) => s.solveDailyPuzzle);
  const puzzleSolvedDate = useProgressStore((s) => s.puzzleSolvedDate);
  const logManualSession = useEventLogStore((s) => s.logManualSession);

  const puzzle = useMemo(() => generateDailyPuzzle(), []);
  const alreadySolved = puzzleSolvedDate === getTodayDateStr();

  const [phase, setPhase] = useState<Phase>('intro');
  const [remainingMs, setRemainingMs] = useState(PUZZLE_TIME_MS);
  const [solved, setSolved] = useState(false);

  const startedAtRef = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deadlineRef = useRef(0);

  useEffect(() => () => { if (tickRef.current) clearInterval(tickRef.current); }, []);

  const stopTick = () => { if (tickRef.current) clearInterval(tickRef.current); tickRef.current = null; };

  const start = () => {
    const now = Date.now();
    startedAtRef.current = now;
    deadlineRef.current = now + PUZZLE_TIME_MS;
    setRemainingMs(PUZZLE_TIME_MS);
    setSolved(false);
    setPhase('playing');
    stopTick();
    tickRef.current = setInterval(() => {
      const left = deadlineRef.current - Date.now();
      setRemainingMs(Math.max(0, left));
      if (left <= 0) handleTimedOut();
    }, 100);
  };

  const handleTimedOut = useCallback(() => {
    stopTick();
    logPuzzle(false);
    setPhase('done');
  }, []);

  const handleSolved = useCallback(() => {
    stopTick();
    setSolved(true);
    logPuzzle(true);
    if (!alreadySolved) solveDailyPuzzle(PUZZLE_XP_REWARD);
    setPhase('done');
  }, [alreadySolved]);

  const logPuzzle = (success: boolean) => {
    logManualSession({
      source: 'puzzle',
      exerciseType: 'pattern',
      domain: 'reasoning',
      interaction: 'multiple-choice',
      startDifficulty: 'hard',
      startedAtMs: startedAtRef.current,
      questions: [{
        index: 0,
        prompt: `Daily Puzzle: ${puzzle.type}`,
        correctAnswer: success ? 'solved' : 'unsolved',
        userAnswer: success ? 'solved' : 'timed out',
        isCorrect: success,
        responseTimeMs: Date.now() - startedAtRef.current,
        parTimeMs: PUZZLE_TIME_MS,
        difficulty: 'hard',
        pointsEarned: success ? PUZZLE_XP_REWARD : 0,
      }],
    });
  };

  const close = () => { stopTick(); navigation.goBack(); };

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const urgent = remainingMs <= 30_000;
  const meta = { emoji: puzzle.emoji, name: puzzle.title, desc: puzzle.blurb };

  if (alreadySolved && phase === 'intro') {
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Text style={styles.bigEmoji}>🧩</Text>
        <Text style={styles.title}>Puzzle solved!</Text>
        <Text style={styles.body}>A fresh one unlocks tomorrow.</Text>
        <View style={styles.actions}><PrimaryButton label="Back" onPress={close} variant="primary" /></View>
      </View>
    );
  }

  if (phase === 'intro') {
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <TouchableOpacity style={[styles.closeBtn, { top: insets.top + 12 }]} onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close the puzzle">
          <Text style={styles.closeBtnText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.bigEmoji}>{meta.emoji}</Text>
        <Text style={styles.kicker}>PUZZLE OF THE DAY</Text>
        <Text style={styles.title}>{meta.name}</Text>
        <Text style={styles.body}>{meta.desc}{'\n\n'}You have {Math.round(PUZZLE_TIME_MS / 60_000)} minutes. Earn {PUZZLE_XP_REWARD} XP if you solve it!</Text>
        <View style={styles.actions}>
          <PrimaryButton label="Start the puzzle" onPress={start} variant="primary" />
          <PrimaryButton label="Maybe later" onPress={close} variant="ghost" style={{ marginTop: Spacing.sm }} />
        </View>
      </View>
    );
  }

  if (phase === 'done') {
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Text style={styles.bigEmoji}>{solved ? '🎉' : '⏰'}</Text>
        <Text style={styles.title}>{solved ? 'Puzzle Solved!' : 'Time\'s up!'}</Text>
        {solved ? (
          <Text style={styles.reward}>+{PUZZLE_XP_REWARD} XP</Text>
        ) : (
          <Text style={styles.body}>Better luck tomorrow!</Text>
        )}
        <View style={styles.actions}>
          {!solved && !alreadySolved && <PrimaryButton label="Try again" onPress={start} variant="primary" />}
          <PrimaryButton label="Back" onPress={close} variant={!solved ? 'ghost' : 'primary'} style={{ marginTop: Spacing.sm }} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.flex, { paddingTop: insets.top + Spacing.sm, paddingBottom: insets.bottom + Spacing.lg }]}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.topClose} onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close the puzzle">
          <Text style={styles.closeBtnText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>{meta.name}</Text>
        <View style={[styles.timerChip, urgent && styles.timerChipUrgent]}>
          <Text style={[styles.timerText, urgent && styles.timerTextUrgent]}>
            ⏱ {minutes}:{String(secs).padStart(2, '0')}
          </Text>
        </View>
      </View>
      <View style={styles.timerTrack}>
        <View style={[styles.timerFill, { width: `${(remainingMs / PUZZLE_TIME_MS) * 100}%`, backgroundColor: urgent ? Colors.error : Colors.primary }]} />
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.playArea}>
        {puzzle.type === 'number-cross' && <NumberCrossUI puzzle={puzzle} onSolved={handleSolved} />}
        {puzzle.type === 'anagram' && <AnagramUI puzzle={puzzle} onSolved={handleSolved} />}
        {puzzle.type === 'logic' && <LogicUI puzzle={puzzle} onSolved={handleSolved} />}
      </ScrollView>
    </View>
  );
}

// ─── Number Cross UI ──────────────────────────────────────────────────────────

function NumberCrossUI({ puzzle, onSolved }: { puzzle: NumberCrossPuzzle; onSolved: () => void }) {
  const [grid, setGrid] = useState<(string | null)[][]>(
    puzzle.grid.map((row) => row.map((v) => (v !== null ? String(v) : '')))
  );
  const locked = puzzle.grid.map((row) => row.map((v) => v !== null));

  const handleChange = (r: number, c: number, val: string) => {
    const num = val.replace(/[^1-9]/g, '').slice(0, 1);
    const next = grid.map((row) => [...row]);
    next[r][c] = num;
    setGrid(next);

    const allFilled = next.every((row) => row.every((v) => v !== ''));
    if (allFilled) {
      const nums = next.map((row) => row.map((v) => parseInt(v || '0', 10)));
      const rowsMatch = nums.every((row, i) => row.reduce((a, b) => a + b, 0) === puzzle.rowTargets[i]);
      const colsMatch = puzzle.colTargets.every((target, ci) =>
        nums.reduce((sum, row) => sum + row[ci], 0) === target
      );
      if (rowsMatch && colsMatch) onSolved();
    }
  };

  return (
    <View style={gridStyles.container}>
      <Text style={gridStyles.hint}>Fill each cell (1-9) so rows and columns hit the targets</Text>
      <View style={gridStyles.grid}>
        {/* Column targets header */}
        <View style={gridStyles.row}>
          <View style={gridStyles.targetCorner} />
          {puzzle.colTargets.map((t, c) => (
            <View key={`ct-${c}`} style={gridStyles.targetCell}>
              <Text style={gridStyles.targetText}>{t}</Text>
            </View>
          ))}
        </View>
        {grid.map((row, r) => (
          <View key={`r-${r}`} style={gridStyles.row}>
            <View style={gridStyles.targetCell}>
              <Text style={gridStyles.targetText}>{puzzle.rowTargets[r]}</Text>
            </View>
            {row.map((val, c) => (
              <View key={`c-${r}-${c}`} style={[gridStyles.cell, locked[r][c] && gridStyles.cellLocked]}>
                {locked[r][c] ? (
                  <Text style={gridStyles.cellLockedText}>{val}</Text>
                ) : (
                  <TextInput
                    style={gridStyles.cellInput}
                    value={val ?? ''}
                    onChangeText={(v) => handleChange(r, c, v)}
                    keyboardType="number-pad"
                    maxLength={1}
                    textAlign="center"
                  />
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const gridStyles = StyleSheet.create({
  container: { alignItems: 'center', gap: Spacing.md },
  hint: { fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'center' },
  grid: { gap: 2 },
  row: { flexDirection: 'row', gap: 2 },
  targetCorner: { width: 52, height: 52 },
  targetCell: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primaryLight, borderRadius: Radius.sm },
  targetText: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.primary },
  cell: { width: 52, height: 52, borderRadius: Radius.sm, backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  cellLocked: { backgroundColor: Colors.surfaceAlt, borderColor: Colors.surfaceAlt },
  cellLockedText: { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textSecondary },
  cellInput: { width: 48, height: 48, fontSize: FontSize.xl, fontWeight: FontWeight.extrabold, color: Colors.text },
});

// ─── Anagram UI ───────────────────────────────────────────────────────────────

function AnagramUI({ puzzle, onSolved }: { puzzle: AnagramPuzzle; onSolved: () => void }) {
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const inputRef = useRef<TextInput>(null);

  const round = puzzle.rounds[index];

  const handleSubmit = () => {
    const answer = input.trim().toUpperCase();
    if (answer === round.answer) {
      setFeedback('correct');
      setTimeout(() => {
        setFeedback(null);
        setInput('');
        if (index + 1 >= puzzle.rounds.length) {
          onSolved();
        } else {
          setIndex(index + 1);
          inputRef.current?.focus();
        }
      }, 600);
    } else {
      setFeedback('wrong');
      setTimeout(() => setFeedback(null), 800);
    }
  };

  return (
    <View style={anagramStyles.container}>
      <Text style={anagramStyles.progress}>Word {index + 1} of {puzzle.rounds.length}</Text>
      <Text style={anagramStyles.hint}>💡 {round.hint}</Text>
      <View style={anagramStyles.letterRow}>
        {round.scrambled.split('').map((ch, i) => (
          <View key={i} style={anagramStyles.letterTile}>
            <Text style={anagramStyles.letterText}>{ch}</Text>
          </View>
        ))}
      </View>
      <TextInput
        ref={inputRef}
        style={[
          anagramStyles.input,
          feedback === 'correct' && { borderColor: Colors.success },
          feedback === 'wrong' && { borderColor: Colors.error },
        ]}
        value={input}
        onChangeText={setInput}
        placeholder="Type the word..."
        placeholderTextColor={Colors.textMuted}
        autoCapitalize="characters"
        autoCorrect={false}
        onSubmitEditing={handleSubmit}
        returnKeyType="go"
      />
      <PrimaryButton label="Check" onPress={handleSubmit} variant="primary" />
      {feedback === 'wrong' && <Text style={anagramStyles.wrongText}>Not quite — try again!</Text>}
    </View>
  );
}

const anagramStyles = StyleSheet.create({
  container: { alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.md },
  progress: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textMuted },
  hint: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center' },
  letterRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  letterTile: {
    width: 48, height: 56, borderRadius: Radius.md, backgroundColor: Colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  letterText: { fontSize: 26, fontWeight: FontWeight.extrabold, color: Colors.primary },
  input: {
    width: '100%', borderWidth: 2, borderColor: Colors.border, borderRadius: Radius.md,
    paddingVertical: 14, paddingHorizontal: Spacing.md,
    fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.text,
    textAlign: 'center', backgroundColor: Colors.surface, letterSpacing: 4,
  },
  wrongText: { fontSize: FontSize.sm, color: Colors.error, fontWeight: FontWeight.medium },
});

// ─── Logic UI ─────────────────────────────────────────────────────────────────

function LogicUI({ puzzle, onSolved }: { puzzle: LogicPuzzle; onSolved: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);

  const handlePick = (choice: string) => {
    if (feedback) return;
    setSelected(choice);
    if (choice === puzzle.answer) {
      setFeedback('correct');
      setTimeout(() => onSolved(), 800);
    } else {
      setFeedback('wrong');
      setTimeout(() => { setFeedback(null); setSelected(null); }, 1000);
    }
  };

  return (
    <View style={logicStyles.container}>
      <Text style={logicStyles.scenario}>{puzzle.scenario}</Text>
      <View style={logicStyles.clueBox}>
        <Text style={logicStyles.clueHeader}>CLUES</Text>
        {puzzle.clues.map((clue, i) => (
          <Text key={i} style={logicStyles.clue}>• {clue}</Text>
        ))}
      </View>
      <Text style={logicStyles.question}>{puzzle.question}</Text>
      <View style={logicStyles.choices}>
        {puzzle.choices.map((c) => {
          const isSelected = selected === c;
          const isCorrectPick = feedback === 'correct' && isSelected;
          const isWrongPick = feedback === 'wrong' && isSelected;
          return (
            <TouchableOpacity
              key={c}
              style={[
                logicStyles.choiceBtn,
                isCorrectPick && logicStyles.choiceCorrect,
                isWrongPick && logicStyles.choiceWrong,
              ]}
              onPress={() => handlePick(c)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Answer: ${c}`}
              accessibilityState={{ selected: isSelected }}
            >
              <Text style={[
                logicStyles.choiceText,
                isCorrectPick && { color: Colors.success },
                isWrongPick && { color: Colors.error },
              ]}>{c}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {feedback === 'wrong' && <Text style={logicStyles.wrongHint}>Not right — re-read the clues!</Text>}
    </View>
  );
}

const logicStyles = StyleSheet.create({
  container: { gap: Spacing.md, paddingHorizontal: Spacing.sm },
  scenario: { fontSize: FontSize.md, color: Colors.text, lineHeight: 24, textAlign: 'center' },
  clueBox: { backgroundColor: Colors.surfaceAlt, borderRadius: Radius.md, padding: Spacing.md, gap: 6 },
  clueHeader: { fontSize: FontSize.xs, fontWeight: FontWeight.extrabold, color: Colors.primary, letterSpacing: 1, marginBottom: 4 },
  clue: { fontSize: FontSize.md, color: Colors.text, lineHeight: 22 },
  question: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.text, textAlign: 'center' },
  choices: { gap: Spacing.sm },
  choiceBtn: { backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.md, paddingVertical: 14, alignItems: 'center' },
  choiceCorrect: { borderColor: Colors.success, backgroundColor: Colors.successLight },
  choiceWrong: { borderColor: Colors.error, backgroundColor: Colors.errorLight },
  choiceText: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.text },
  wrongHint: { fontSize: FontSize.sm, color: Colors.error, textAlign: 'center', fontWeight: FontWeight.medium },
});

// ─── Main styles ──────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl },
  closeBtn: { position: 'absolute', right: 20, width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  closeBtnText: { fontSize: 18, fontWeight: FontWeight.bold, color: Colors.textSecondary },
  bigEmoji: { fontSize: 64, marginBottom: Spacing.md },
  kicker: { fontSize: FontSize.sm, fontWeight: FontWeight.extrabold, color: Colors.primary, letterSpacing: 1, marginBottom: Spacing.xs },
  title: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text, textAlign: 'center', marginBottom: Spacing.sm },
  body: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', lineHeight: 24, marginBottom: Spacing.lg },
  reward: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.success, marginBottom: Spacing.md },
  actions: { alignSelf: 'stretch', marginTop: Spacing.md },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.lg, marginBottom: Spacing.sm },
  topClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.text },
  timerChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full, backgroundColor: Colors.primaryLight },
  timerChipUrgent: { backgroundColor: '#FFE3E3' },
  timerText: { fontSize: FontSize.sm, fontWeight: FontWeight.extrabold, color: Colors.primary },
  timerTextUrgent: { color: Colors.error },
  timerTrack: { height: 5, backgroundColor: Colors.border, overflow: 'hidden', marginHorizontal: Spacing.lg, borderRadius: 3 },
  timerFill: { height: 5, borderRadius: 3 },
  playArea: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.lg },
});
