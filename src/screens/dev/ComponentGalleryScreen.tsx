import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../types';
import type { SessionRecord } from '../../store/progressStore';
import { Colors, Spacing, Radius, FontSize, FontWeight } from '../../constants/theme';
import { DOMAIN_META, DOMAIN_ORDER } from '../../constants/domains';
import Card from '../../components/Card';
import PrimaryButton from '../../components/PrimaryButton';
import ProgressBar from '../../components/ProgressBar';
import GoogleSignInButton from '../../components/GoogleSignInButton';
import TrainingCalendar from '../../components/TrainingCalendar';
import ErrorBoundary from '../../components/ErrorBoundary';
import ChoiceAnswer from '../exercises/interactions/ChoiceAnswer';
import SequenceTiles from '../exercises/interactions/SequenceTiles';

type Nav = NativeStackNavigationProp<RootStackParamList>;

// ─── Mock data for data-driven components ─────────────────────────────────────

function makeMockHistory(): SessionRecord[] {
  const out: SessionRecord[] = [];
  const today = new Date();
  for (let i = 0; i < 24; i++) {
    if (Math.random() < 0.4) continue; // leave gaps
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const reps = 1 + Math.floor(Math.random() * 3);
    for (let k = 0; k < reps; k++) {
      out.push({
        date,
        exerciseType: 'multiplication',
        domain: 'speed',
        accuracy: 0.8,
        avgResponseTimeMs: 2500,
        totalScore: 900,
        xpEarned: 90,
        difficulty: 'easy',
        completedAt: d.toISOString(),
      });
    }
  }
  return out;
}

// ─── Layout helpers ───────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Variant({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.variant}>
      <Text style={styles.variantLabel}>{label}</Text>
      {children}
    </View>
  );
}

// ─── Interactive demos ────────────────────────────────────────────────────────

function ChoiceDemo() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <View style={{ gap: Spacing.sm }}>
      <ChoiceAnswer choices={['10', '12', '9', '11']} onPick={setPicked} />
      <Text style={styles.caption}>Picked: {picked ?? '—'}</Text>
    </View>
  );
}

function TilesDemo() {
  const tiles = ['🍎', '🍌', '🍇', '🍓', '🥝'];
  const [used, setUsed] = useState<number[]>([]);
  return (
    <View style={{ gap: Spacing.sm }}>
      <SequenceTiles
        tiles={tiles}
        usedIndices={used}
        onTap={(i) => setUsed((p) => [...p, i])}
        onUndo={() => setUsed((p) => p.slice(0, -1))}
      />
      <Text style={styles.caption}>Order: {used.map((i) => tiles[i]).join(' ') || '—'}</Text>
    </View>
  );
}

function Boom({ crash }: { crash: boolean }) {
  if (crash) throw new Error('Demo error from the gallery');
  return <Text style={styles.caption}>Working content ✓ — tap to make the child throw</Text>;
}

function ErrorBoundaryDemo() {
  const [crash, setCrash] = useState(false);
  return (
    <View style={{ gap: Spacing.sm }}>
      {/* key remounts the boundary so the demo can recover after a crash */}
      <ErrorBoundary key={crash ? 'crashed' : 'ok'}>
        <Boom crash={crash} />
      </ErrorBoundary>
      <PrimaryButton
        label={crash ? 'Reset' : 'Trigger error'}
        onPress={() => setCrash((c) => !c)}
        variant={crash ? 'primary' : 'secondary'}
      />
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ComponentGalleryScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const mockHistory = useMemo(makeMockHistory, []);

  return (
    <View style={styles.flex}>
      <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
        <Text style={styles.topTitle}>🎨 Component Gallery</Text>
        <TouchableOpacity style={styles.closeBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + Spacing.xl }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.devNote}>Dev-only catalog · every component in its key states</Text>

        {/* ── Design tokens ─────────────────────────────────────────────── */}
        <Section title="Colors">
          <View style={styles.swatchGrid}>
            {Object.entries(Colors).map(([name, value]) => (
              <View key={name} style={styles.swatch}>
                <View style={[styles.swatchChip, { backgroundColor: value as string }]} />
                <Text style={styles.swatchName}>{name}</Text>
                <Text style={styles.swatchValue}>{value as string}</Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Spacing">
          {Object.entries(Spacing).map(([name, value]) => (
            <View key={name} style={styles.scaleRow}>
              <Text style={styles.scaleLabel}>{name} · {value}</Text>
              <View style={[styles.scaleBar, { width: value as number }]} />
            </View>
          ))}
        </Section>

        <Section title="Radius">
          <View style={styles.radiusRow}>
            {Object.entries(Radius).map(([name, value]) => (
              <View key={name} style={styles.radiusItem}>
                <View style={[styles.radiusBox, { borderRadius: value as number }]} />
                <Text style={styles.swatchName}>{name}</Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Type scale">
          {Object.entries(FontSize).map(([name, value]) => (
            <Text key={name} style={{ fontSize: value as number, color: Colors.text, marginBottom: 6 }}>
              {name} · {value} — Brain Cortex
            </Text>
          ))}
        </Section>

        <Section title="Cognitive domains">
          <View style={styles.swatchGrid}>
            {DOMAIN_ORDER.map((d) => {
              const meta = DOMAIN_META[d];
              return (
                <View key={d} style={styles.swatch}>
                  <View style={[styles.swatchChip, { backgroundColor: meta.color, alignItems: 'center', justifyContent: 'center' }]}>
                    <Text style={{ fontSize: 18 }}>{meta.icon}</Text>
                  </View>
                  <Text style={styles.swatchName}>{meta.label}</Text>
                </View>
              );
            })}
          </View>
        </Section>

        {/* ── Components ─────────────────────────────────────────────────── */}
        <Section title="PrimaryButton">
          <Variant label="variants">
            <View style={{ gap: Spacing.sm }}>
              <PrimaryButton label="Primary" onPress={() => {}} variant="primary" />
              <PrimaryButton label="Secondary" onPress={() => {}} variant="secondary" />
              <PrimaryButton label="Ghost" onPress={() => {}} variant="ghost" />
            </View>
          </Variant>
          <Variant label="sizes">
            <View style={{ gap: Spacing.sm }}>
              <PrimaryButton label="Small" onPress={() => {}} size="sm" />
              <PrimaryButton label="Medium" onPress={() => {}} size="md" />
              <PrimaryButton label="Large" onPress={() => {}} size="lg" />
            </View>
          </Variant>
          <Variant label="states">
            <View style={{ gap: Spacing.sm }}>
              <PrimaryButton label="Loading" onPress={() => {}} loading />
              <PrimaryButton label="Disabled" onPress={() => {}} disabled />
            </View>
          </Variant>
        </Section>

        <Section title="Card">
          <Variant label="default">
            <Card variant="default"><Text style={styles.cardText}>Default card</Text></Card>
          </Variant>
          <Variant label="elevated">
            <Card variant="elevated"><Text style={styles.cardText}>Elevated card</Text></Card>
          </Variant>
          <Variant label="tinted">
            <Card variant="tinted"><Text style={styles.cardText}>Tinted card</Text></Card>
          </Variant>
        </Section>

        <Section title="ProgressBar">
          <Variant label="25% · with %">
            <ProgressBar progress={0.25} showPercent animated={false} />
          </Variant>
          <Variant label="65% · labelled">
            <ProgressBar progress={0.65} label="Level 4 → 5" showPercent animated={false} />
          </Variant>
          <Variant label="90% · custom color & height">
            <ProgressBar progress={0.9} color={Colors.success} height={12} animated={false} />
          </Variant>
        </Section>

        <Section title="ChoiceAnswer (interactive)">
          <ChoiceDemo />
        </Section>

        <Section title="SequenceTiles (interactive)">
          <TilesDemo />
        </Section>

        <Section title="TrainingCalendar">
          <Card variant="elevated"><TrainingCalendar history={mockHistory} /></Card>
        </Section>

        <Section title="GoogleSignInButton">
          <GoogleSignInButton />
        </Section>

        <Section title="ErrorBoundary (interactive)">
          <Card variant="elevated"><ErrorBoundaryDemo /></Card>
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  topTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.text },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 14, color: Colors.textSecondary, fontWeight: FontWeight.semibold },
  container: { padding: Spacing.md },
  devNote: { fontSize: FontSize.xs, color: Colors.textMuted, marginBottom: Spacing.md },

  section: { marginBottom: Spacing.xl },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  variant: { marginBottom: Spacing.md },
  variantLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  caption: { fontSize: FontSize.sm, color: Colors.textSecondary },
  cardText: { fontSize: FontSize.md, color: Colors.text, fontWeight: FontWeight.medium },

  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  swatch: { width: '30%', gap: 4 },
  swatchChip: { height: 44, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border },
  swatchName: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold, color: Colors.text },
  swatchValue: { fontSize: 9, color: Colors.textMuted },

  scaleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginBottom: 6 },
  scaleLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, width: 64 },
  scaleBar: { height: 12, backgroundColor: Colors.primary, borderRadius: 4 },

  radiusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  radiusItem: { alignItems: 'center', gap: 4 },
  radiusBox: { width: 48, height: 48, backgroundColor: Colors.primaryLight, borderWidth: 1.5, borderColor: Colors.primary },
});
