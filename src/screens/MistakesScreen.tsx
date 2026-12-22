import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../constants/theme';
import Card from '../components/Card';
import { MistakeEntry, mistakeKey, useMistakeStore } from '../store/mistakeStore';
import { getEngine, isExerciseAvailable } from '../utils/engines';
import { recordOutcome } from '../utils/engines/recentItems';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * The things you keep getting wrong, and a way to actually work through them.
 *
 * Every wrong answer has been recorded since the app shipped, but nothing ever
 * read the record back: the store's own read methods weren't called from
 * anywhere, so a missed question was written down and then never seen again.
 * This is the missing half.
 *
 * The review here is deliberately self-graded rather than multiple choice. A
 * stored mistake keeps the question and the two answers, not the original
 * options, and free recall followed by checking yourself is a stronger form of
 * retrieval practice than picking from four choices anyway.
 */

export default function MistakesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const mistakes = useMistakeStore((s) => s.mistakes);
  const [reviewing, setReviewing] = useState(false);

  // Oldest-unseen first: the ones you haven't looked at in a while are the
  // ones most likely to have slipped.
  const ordered = useMemo(
    () => [...mistakes].sort((a, b) => a.lastSeen.localeCompare(b.lastSeen)),
    [mistakes],
  );

  if (reviewing && ordered.length > 0) {
    return <ReviewRun queue={ordered} onDone={() => setReviewing(false)} />;
  }

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.xxl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Your mistakes</Text>
      </View>

      {ordered.length === 0 ? (
        <Card variant="elevated" style={styles.emptyCard} padding="lg">
          <Text style={styles.emptyEmoji}>🎯</Text>
          <Text style={styles.emptyTitle}>Nothing to review</Text>
          <Text style={styles.emptyBody}>
            Questions you get wrong collect here. Get one right three times in a row
            and it graduates off the list.
          </Text>
        </Card>
      ) : (
        <>
          <Text style={styles.lede}>
            {ordered.length} {ordered.length === 1 ? 'question' : 'questions'} you've missed.
            Get one right three times running and it drops off the list.
          </Text>

          <TouchableOpacity
            style={styles.reviewBtn}
            onPress={() => setReviewing(true)}
            accessibilityRole="button"
            accessibilityLabel={`Review ${ordered.length} missed questions`}
            activeOpacity={0.85}
          >
            <Text style={styles.reviewBtnText}>Review them</Text>
            <Text style={styles.reviewBtnSub}>Recall first, then check yourself</Text>
          </TouchableOpacity>

          {ordered.map((m) => (
            <MistakeRow key={mistakeKey(m)} entry={m} />
          ))}
        </>
      )}
    </ScrollView>
  );
}

function exerciseTitle(entry: MistakeEntry): string {
  // Retired engines stay registered so old records still render.
  return isExerciseAvailable(entry.exerciseType)
    ? getEngine(entry.exerciseType).meta.title
    : entry.exerciseType;
}

/** The line above the question, when it says something the question doesn't. */
function instructionFor(entry: MistakeEntry): string | null {
  return entry.displayText && entry.prompt !== entry.displayText ? entry.prompt : null;
}

function MistakeRow({ entry }: { entry: MistakeEntry }) {
  return (
    <Card variant="elevated" style={styles.row} padding="md">
      <View style={styles.rowHeader}>
        <Text style={styles.rowExercise}>{exerciseTitle(entry)}</Text>
        <View style={styles.progressPips}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[styles.pip, i < entry.consecutiveCorrect && styles.pipFilled]}
            />
          ))}
        </View>
      </View>
      {instructionFor(entry) && <Text style={styles.rowInstruction}>{instructionFor(entry)}</Text>}
      <Text style={styles.rowQuestion}>{entry.displayText || entry.prompt}</Text>
      <View style={styles.answers}>
        <Text style={styles.wrongAnswer}>You said {entry.userAnswer}</Text>
        <Text style={styles.rightAnswer}>Answer {entry.correctAnswer}</Text>
      </View>
    </Card>
  );
}

/**
 * Free-recall review. Show the question, let the player commit to an answer in
 * their head, then reveal. Self-grading is the point, the effort of retrieving
 * before checking is what makes it stick.
 */
function ReviewRun({ queue, onDone }: { queue: MistakeEntry[]; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const recordReview = useMistakeStore((s) => s.recordReview);
  // Snapshot the queue once: grading an item removes it from the store, and a
  // list that reshuffles underneath you mid-review is disorienting.
  const [items] = useState(() => queue.slice(0, 20));
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [knew, setKnew] = useState(0);

  const entry = items[index];
  const isLast = index >= items.length - 1;

  const advance = (gotIt: boolean) => {
    // Feed the exercise's own spaced schedule, so a word you've just worked
    // through stops coming straight back in the next session, and one you're
    // still losing comes back sooner.
    //
    // Deliberately not fed into times-table fact mastery: a fact only counts
    // as mastered there once it's answered *fast*, and an untimed self-graded
    // review is not that evidence.
    if (entry.reviewBucket && entry.reviewKey) {
      recordOutcome(entry.reviewBucket, entry.reviewKey, gotIt);
    }
    recordReview(entry, gotIt);
    if (gotIt) setKnew((k) => k + 1);
    if (isLast) { onDone(); return; }
    setRevealed(false);
    setIndex((i) => i + 1);
  };

  return (
    <View style={[styles.flex, styles.reviewWrap, { paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + Spacing.lg }]}>
      <View style={styles.reviewTop}>
        <TouchableOpacity onPress={onDone} accessibilityRole="button" accessibilityLabel="Stop reviewing">
          <Text style={styles.reviewClose}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.reviewCount}>{index + 1} / {items.length}</Text>
        <Text style={styles.reviewScore}>✓ {knew}</Text>
      </View>

      <View style={styles.reviewBody}>
        <Text style={styles.reviewExercise}>{exerciseTitle(entry)}</Text>
        {instructionFor(entry) && (
          <Text style={styles.reviewInstruction}>{instructionFor(entry)}</Text>
        )}
        <Text style={styles.reviewQuestion}>{entry.displayText || entry.prompt}</Text>

        {revealed ? (
          <View style={styles.revealBox}>
            <Text style={styles.revealLabel}>ANSWER</Text>
            <Text style={styles.revealAnswer}>{entry.correctAnswer}</Text>
            <Text style={styles.revealPrevious}>Last time you said {entry.userAnswer}</Text>
          </View>
        ) : (
          <Text style={styles.reviewHint}>Answer it in your head first.</Text>
        )}
      </View>

      {revealed ? (
        <View style={styles.gradeRow}>
          <TouchableOpacity
            style={[styles.gradeBtn, styles.gradeMissed]}
            onPress={() => advance(false)}
            accessibilityRole="button"
            accessibilityLabel="Still learning this one, show it again sooner"
            activeOpacity={0.85}
          >
            <Text style={styles.gradeMissedText}>Still learning</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.gradeBtn, styles.gradeKnew]}
            onPress={() => advance(true)}
            accessibilityRole="button"
            accessibilityLabel="I knew it, space this one out"
            activeOpacity={0.85}
          >
            <Text style={styles.gradeKnewText}>I knew it</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={styles.revealBtn}
          onPress={() => setRevealed(true)}
          accessibilityRole="button"
          accessibilityLabel="Show the answer"
          activeOpacity={0.85}
        >
          <Text style={styles.revealBtnText}>Show the answer</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.md, gap: Spacing.md },

  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  backButton: {
    width: 36, height: 36, borderRadius: Radius.full,
    backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  backText: { fontSize: 26, lineHeight: 28, color: Colors.text, marginTop: -4 },
  title: { flex: 1, fontSize: FontSize.xxl, fontWeight: FontWeight.bold, color: Colors.text },
  lede: { fontSize: FontSize.md, color: Colors.textSecondary, lineHeight: 21 },

  emptyCard: { alignItems: 'center', gap: Spacing.sm },
  emptyEmoji: { fontSize: 40 },
  emptyTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.text },
  emptyBody: { fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },

  reviewBtn: {
    backgroundColor: Colors.primary, borderRadius: Radius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 2, ...Shadow.md,
  },
  reviewBtnText: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.white },
  reviewBtnSub: { fontSize: FontSize.sm, color: 'rgba(255,255,255,0.9)' },

  row: { gap: Spacing.xs },
  rowHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowExercise: {
    fontSize: FontSize.xs, fontWeight: FontWeight.bold,
    letterSpacing: 0.8, color: Colors.textMuted, textTransform: 'uppercase',
  },
  progressPips: { flexDirection: 'row', gap: 4 },
  pip: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.border },
  pipFilled: { backgroundColor: Colors.success },
  rowInstruction: { fontSize: FontSize.sm, color: Colors.textSecondary },
  rowQuestion: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text, lineHeight: 21 },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, marginTop: 2 },
  wrongAnswer: { fontSize: FontSize.sm, color: Colors.errorText },
  rightAnswer: { fontSize: FontSize.sm, color: Colors.successText, fontWeight: FontWeight.semibold },

  reviewWrap: { paddingHorizontal: Spacing.md, justifyContent: 'space-between' },
  reviewTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reviewClose: { fontSize: 20, color: Colors.textSecondary },
  reviewCount: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.textSecondary },
  reviewScore: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.successText },
  reviewBody: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.md },
  reviewExercise: {
    fontSize: FontSize.xs, fontWeight: FontWeight.bold, letterSpacing: 0.8,
    color: Colors.textMuted, textTransform: 'uppercase',
  },
  reviewInstruction: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center' },
  reviewQuestion: {
    fontSize: FontSize.xxl, fontWeight: FontWeight.bold,
    color: Colors.text, textAlign: 'center', lineHeight: 32,
  },
  reviewHint: { fontSize: FontSize.sm, color: Colors.textMuted },
  revealBox: {
    alignItems: 'center', gap: 4, padding: Spacing.md,
    backgroundColor: Colors.successLight, borderRadius: Radius.lg, alignSelf: 'stretch',
  },
  revealLabel: { fontSize: FontSize.xs, fontWeight: FontWeight.bold, letterSpacing: 1, color: Colors.successText },
  revealAnswer: { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.text, textAlign: 'center' },
  revealPrevious: { fontSize: FontSize.sm, color: Colors.textSecondary },

  revealBtn: {
    backgroundColor: Colors.primary, borderRadius: Radius.lg,
    padding: Spacing.md, alignItems: 'center', ...Shadow.md,
  },
  revealBtnText: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.white },
  gradeRow: { flexDirection: 'row', gap: Spacing.sm },
  gradeBtn: { flex: 1, borderRadius: Radius.lg, padding: Spacing.md, alignItems: 'center' },
  gradeMissed: { backgroundColor: Colors.surfaceAlt },
  gradeMissedText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.textSecondary },
  gradeKnew: { backgroundColor: Colors.successStrong },
  gradeKnewText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.white },
});
