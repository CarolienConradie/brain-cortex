import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Difficulty } from '../../types';
import { Colors, DomainText, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../constants/theme';
import { DOMAIN_META } from '../../constants/domains';
import PrimaryButton from '../../components/PrimaryButton';
import ProgressBar from '../../components/ProgressBar';
import ChoiceAnswer from '../exercises/interactions/ChoiceAnswer';
import RecallSlots from '../exercises/interactions/RecallSlots';
import SequenceTiles from '../exercises/interactions/SequenceTiles';
import { MemoryStudy } from '../exercises/interactions/StudyPhase';
import { viewQuestion } from '../exercises/questionView';
import type { QuizAnswer, QuizItem } from './fixedQuiz';

/**
 * Asks a fixed quiz, one question after another, with no feedback between
 * them. The clock starts when this mounts, so show it once the player has
 * pressed start, not behind the intro.
 */
export default function QuizRunner({
  items,
  difficulty,
  onDone,
}: {
  items: QuizItem[];
  difficulty: Difficulty;
  onDone: (answers: QuizAnswer[], startedAtMs: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [studiedIndex, setStudiedIndex] = useState(-1);
  const [userInput, setUserInput] = useState('');
  const [seqAnswer, setSeqAnswer] = useState<number[]>([]);

  const startedAtRef = useRef(Date.now());
  const questionStartRef = useRef(Date.now());
  const answersRef = useRef<QuizAnswer[]>([]);

  const { engine, question } = items[index];
  const { interaction, prompt, body, bodyStyle } = viewQuestion(engine, question);
  const { domain } = engine.meta;
  const sequence = (question.payload?.sequence as string[] | undefined) ?? [];
  const symbolColors = question.payload?.symbolColors as Record<string, string> | undefined;
  const tiles = question.choices ?? [];
  const studyMs = interaction === 'sequence-recall' ? engine.studyDurationMs?.(difficulty) : undefined;
  const studying = Boolean(studyMs) && studiedIndex !== index;

  // Clear the last answer. A sequence gets its study time first, and only then
  // does the response clock start.
  useEffect(() => {
    setUserInput('');
    setSeqAnswer([]);
    questionStartRef.current = Date.now();
    if (!studyMs) return;
    const t = setTimeout(() => {
      setStudiedIndex(index);
      questionStartRef.current = Date.now();
    }, studyMs);
    return () => clearTimeout(t);
  }, [index, studyMs]);

  const answer = (rawAnswer: string) => {
    // A quick second tap can land before the next question is up. Without this
    // it would be taken as another answer to the same question.
    if (answersRef.current.length > index) return;
    answersRef.current.push({
      engine,
      question,
      rawAnswer,
      isCorrect: engine.isCorrect(question, rawAnswer),
      responseTimeMs: Date.now() - questionStartRef.current,
    });
    if (index + 1 < items.length) setIndex(index + 1);
    else onDone(answersRef.current, startedAtRef.current);
  };

  const handleNumericNext = () => {
    if (userInput.trim() !== '') answer(userInput);
  };

  const handleTapTile = (tileIndex: number) => {
    const next = [...seqAnswer, tileIndex];
    setSeqAnswer(next);
    if (next.length >= sequence.length) answer(next.map((i) => tiles[i]).join(','));
  };

  return (
    <View
      style={[styles.flex, { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.lg }]}
    >
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={[styles.domainChip, { backgroundColor: `${DOMAIN_META[domain].color}18` }]}>
            <Text style={styles.domainChipIcon}>{DOMAIN_META[domain].icon}</Text>
            <Text style={[styles.domainChipLabel, { color: DomainText[domain] }]}>
              {DOMAIN_META[domain].label}
            </Text>
          </View>
          <Text style={styles.counter}>{index + 1} / {items.length}</Text>
        </View>
        <ProgressBar progress={(index + 1) / items.length} color={Colors.primaryText} height={6} />
      </View>

      {studying ? (
        <MemoryStudy sequence={sequence} symbolColors={symbolColors} />
      ) : (
        <>
          <View style={styles.body}>
            <Text style={styles.prompt}>{prompt}</Text>
            {interaction === 'sequence-recall' ? (
              <RecallSlots
                length={sequence.length}
                filled={seqAnswer.map((i) => tiles[i])}
                symbolColors={symbolColors}
              />
            ) : (
              <Text style={[styles.questionText, bodyStyle]}>{body}</Text>
            )}
          </View>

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
            {interaction === 'multiple-choice' && <ChoiceAnswer choices={tiles} onPick={answer} />}
            {interaction === 'sequence-recall' && (
              <SequenceTiles
                tiles={tiles}
                usedIndices={seqAnswer}
                onTap={handleTapTile}
                onUndo={() => setSeqAnswer((prev) => prev.slice(0, -1))}
                symbolColors={symbolColors}
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.lg },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  domainChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  domainChipIcon: { fontSize: 16 },
  domainChipLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  counter: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textSecondary },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  prompt: {
    fontSize: FontSize.lg,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
    textAlign: 'center',
  },
  questionText: {
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    letterSpacing: -1,
    textAlign: 'center',
  },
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
});
