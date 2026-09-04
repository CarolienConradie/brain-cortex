import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../constants/theme';
import Card from '../components/Card';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * What actually helps your brain — the evidence, plainly stated.
 *
 * Two jobs. First, be straight about what training in this app does and
 * doesn't do: the research is clear that drills build fluency in the skills
 * you practise and do not raise general intelligence, and an app that implies
 * otherwise is selling something. Lumosity paid a $2M FTC settlement for
 * exactly that. Saying so costs one screen and buys the rest of the app its
 * credibility.
 *
 * Second, point at what the evidence does support — several of which beat any
 * app, and none of which we'd be able to mention if we'd opened with a claim
 * we couldn't back.
 */

interface Habit {
  icon: string;
  title: string;
  strength: string;
  what: string;
  why: string;
}

const HABITS: Habit[] = [
  {
    icon: '🏃',
    title: 'Move, aerobically',
    strength: 'Strongest evidence',
    what: 'Around 150 minutes a week of something that gets you breathing hard. Brisk walking counts.',
    why: 'The single best-supported thing anyone can do for their thinking. Aerobic exercise improves memory, processing speed and executive function together — a broad gain, not a narrow one — and it increases blood flow to the brain and the volume of the hippocampus.',
  },
  {
    icon: '😴',
    title: 'Sleep properly',
    strength: 'Strongest evidence',
    what: 'Seven to nine hours, at roughly consistent times.',
    why: 'Sleep is when today\'s learning gets consolidated — including anything you trained here. Sleep quality tracks closely with both the structure and the function of the brain, and short nights cost you attention and memory immediately.',
  },
  {
    icon: '🎻',
    title: 'Learn something genuinely hard',
    strength: 'Strong evidence',
    what: 'A new instrument, language, craft or skill — something you are visibly bad at to begin with.',
    why: 'In one controlled study, older adults who spent three months learning digital photography or quilting improved their memory and neural efficiency, with gains lasting up to a year. The groups who socialised or did easy activities gained nothing. Difficulty was the active ingredient, not activity.',
  },
  {
    icon: '🫀',
    title: 'Look after your blood vessels',
    strength: 'Strong evidence',
    what: 'Blood pressure, blood sugar, not smoking. Worth knowing your numbers.',
    why: 'The brain is a very hungry organ fed by very small vessels. The largest multi-domain prevention trial improved cognition using diet, exercise, vascular monitoring and cognitive training together — and the vascular half was doing real work.',
  },
  {
    icon: '👥',
    title: 'Stay engaged with people and problems',
    strength: 'Good evidence',
    what: 'Complex work, real conversations, things that require you to hold several threads at once.',
    why: 'A lifetime of demanding mental and social activity builds cognitive reserve — the buffer that keeps thinking sharp for longer. It is a slow effect, and a real one.',
  },
];

export default function BrainHealthScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();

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
        <Text style={styles.title}>What helps your brain</Text>
      </View>

      {/* The honest bit. Deliberately first — it is the thing that makes the
          rest of the page worth believing. */}
      <Card variant="elevated" style={styles.honestCard} padding="lg">
        <Text style={styles.honestKicker}>STRAIGHT ANSWER</Text>
        <Text style={styles.honestTitle}>Will this raise my IQ?</Text>
        <Text style={styles.honestBody}>
          No — and neither will any other brain-training app. That is worth knowing
          up front, because plenty of them imply otherwise.
        </Text>
        <Text style={styles.honestBody}>
          Reviews covering dozens of trials find the same thing every time: you get
          measurably better at the exercises you practise, somewhat better at very
          similar tasks, and there is no convincing evidence of a change in general
          intelligence. The most-cited result claiming otherwise failed to replicate.
        </Text>
        <Text style={styles.honestBody}>
          What daily training here genuinely gives you is real: fluency in the specific
          skills you drill — arithmetic you don't have to stop and work out, attention
          that holds under time pressure, patterns you spot faster — and a daily habit
          of effortful thinking rather than letting things think for you.
        </Text>
        <View style={styles.honestPull}>
          <Text style={styles.honestPullText}>
            That's a good reason to keep coming back. It just isn't an IQ test.
          </Text>
        </View>
      </Card>

      <Text style={styles.sectionTitle}>What the evidence does support</Text>
      <Text style={styles.sectionSub}>
        Ranked by how strong the research behind each one is. The first two beat
        anything an app can do.
      </Text>

      {HABITS.map((h) => (
        <Card key={h.title} variant="elevated" style={styles.habitCard} padding="lg">
          <View style={styles.habitHeader}>
            <Text style={styles.habitIcon}>{h.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.habitTitle}>{h.title}</Text>
              <View style={styles.strengthChip}>
                <Text style={styles.strengthText}>{h.strength}</Text>
              </View>
            </View>
          </View>
          <Text style={styles.habitWhat}>{h.what}</Text>
          <Text style={styles.habitWhy}>{h.why}</Text>
        </Card>
      ))}

      <Card variant="elevated" style={styles.habitCard} padding="lg">
        <Text style={styles.habitTitle}>How to get the most out of this app</Text>
        <Text style={styles.habitWhy}>
          Difficulty is tuned to keep you around 85% correct, which is where learning
          runs fastest — comfortable enough to stay motivating, hard enough that you're
          still making mistakes to learn from. So a session where you get a few wrong is
          working exactly as intended, and one where you get everything right for several
          sessions running means it's time to move up a level.
        </Text>
        <Text style={styles.habitWhy}>
          The Daily Marathon mixes five different exercises in one sitting. Mixed practice
          is better for retention than drilling one thing at a time, even though it feels
          harder — so it's the best session in here, not just the longest.
        </Text>
      </Card>

      <Text style={styles.footnote}>
        Based on Simons et al. (2016), the ACTIVE trial, Park et al. (2014),
        Melby-Lervåg et al. (2016) and Wilson et al. (2019). General information,
        not medical advice.
      </Text>

      <TouchableOpacity
        style={styles.sourceBtn}
        onPress={() => Linking.openURL('https://pubmed.ncbi.nlm.nih.gov/27697851/')}
        accessibilityRole="link"
        accessibilityLabel="Read the main research review — opens in your browser"
        activeOpacity={0.85}
      >
        <Text style={styles.sourceBtnText}>Read the main review ↗</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.md, gap: Spacing.md },

  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontSize: 26, lineHeight: 28, color: Colors.text, marginTop: -4 },
  title: { flex: 1, fontSize: FontSize.xxl, fontWeight: FontWeight.bold, color: Colors.text },

  honestCard: { borderWidth: 2, borderColor: Colors.primaryLight },
  honestKicker: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    letterSpacing: 1.2,
    color: Colors.primary,
    marginBottom: Spacing.xs,
  },
  honestTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  honestBody: {
    fontSize: FontSize.md,
    lineHeight: 22,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  honestPull: {
    marginTop: Spacing.xs,
    paddingLeft: Spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  honestPullText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    lineHeight: 22,
  },

  sectionTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.text,
    marginTop: Spacing.sm,
  },
  sectionSub: { fontSize: FontSize.sm, color: Colors.textMuted, marginTop: -Spacing.xs },

  habitCard: { gap: Spacing.sm },
  habitHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  habitIcon: { fontSize: 32 },
  habitTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.text },
  strengthChip: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Colors.successLight,
  },
  strengthText: { fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: Colors.success },
  habitWhat: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text, lineHeight: 21 },
  habitWhy: { fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 20 },

  footnote: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    lineHeight: 17,
    marginTop: Spacing.sm,
  },
  sourceBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceAlt,
  },
  sourceBtnText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.textSecondary },
});
