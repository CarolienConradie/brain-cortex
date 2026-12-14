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
import { humanizeMechanic, Mechanic } from '../../utils/engines/levelSpec';
import { multiplicationProgression } from '../../utils/engines/levels/multiplication.levels';
import { ufovProgression } from '../../utils/engines/levels/ufov.levels';
import { ufovEngine } from '../../utils/engines/ufov';
import { UfovStage, UfovStimulus } from '../exercises/interactions/UfovDisplay';
import { buildWeeklyProgress, WeekPoint } from '../../utils/progressChart';
import { RustySkill } from '../../utils/rustySkills';
import { buildMasterySummary } from '../../utils/masterySummary';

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

function makeMockProgressChart(): WeekPoint[] {
  const sessions: { date: string; accuracy: number; exerciseType: any; level?: number }[] = [];
  const today = new Date();
  for (let i = 0; i < 56; i++) {
    if (Math.random() < 0.35) continue;
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    sessions.push({ date, accuracy: 0.7 + Math.random() * 0.25, exerciseType: 'multiplication', level: Math.min(6, 1 + Math.floor(i / 10)) });
  }
  return buildWeeklyProgress(sessions);
}

function makeMockRustySkills(): RustySkill[] {
  return [
    { exerciseType: 'pattern', daysSinceLastPlay: 12, currentLevel: 3, icon: '🧩', title: 'Pattern Finder' },
    { exerciseType: 'stroop', daysSinceLastPlay: 8, currentLevel: 2, icon: '🎯', title: 'Stroop' },
    { exerciseType: 'spelling', daysSinceLastPlay: 6, currentLevel: 4, icon: '🔤', title: 'Spelling' },
  ] as any;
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
      <Text style={styles.caption}>Picked: {picked ?? '-'}</Text>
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
      <Text style={styles.caption}>Order: {used.map((i) => tiles[i]).join(' ') || '-'}</Text>
    </View>
  );
}

function Boom({ crash }: { crash: boolean }) {
  if (crash) throw new Error('Demo error from the gallery');
  return <Text style={styles.caption}>Working content ✓ Tap to make the child throw</Text>;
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
        <TouchableOpacity style={styles.closeBtn} onPress={() => navigation.goBack()}
        accessibilityRole="button"
        accessibilityLabel="Close the gallery">
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + Spacing.xl }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.devNote}>Dev-only catalog · every component in its key states</Text>

        {/* ── Design tokens ─────────────────────────────────────────────── */}
        {/* Every UFOV level's stimulus, rendered statically. On a real trial
            these are on screen for 160–500 ms behind a mask, so this is the
            only practical way to check the layout, that distractors stay
            inside the frame, that the peripheral target sits where the
            eccentricity says, and that a car reads as a car at that size. */}
        <Section title="Wide Vision (UFOV) stimuli">
          {ufovProgression.levels.map((lv) => {
            const q = ufovEngine.generateOne('medium', lv.vector);
            return (
              <Variant
                key={lv.level}
                label={`L${lv.level} ${lv.label} · ${lv.vector.studyMs}ms · ${lv.vector.distractorCount ?? 0} distractors`}
              >
                <UfovStage size={220}>
                  <UfovStimulus
                    centre={String(q.payload?.centre)}
                    peripheral={(q.payload?.peripheral ?? null) as number | null}
                    eccentricity={Number(q.payload?.eccentricity ?? 0.55)}
                    distractors={(q.payload?.distractors ?? []) as never}
                    size={220}
                  />
                </UfovStage>
              </Variant>
            );
          })}
        </Section>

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
              {name} · {value} · Brain Cortex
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
            <ProgressBar progress={0.9} color={Colors.successText} height={12} animated={false} />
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

        {/* ── Level system ───────────────────────────────────────────────── */}
        <Section title="Mechanic chips">
          <Variant label="all mechanics">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {([
                'distractors', 'hint', 'timePressure', 'memoryLoad', 'mixedSkills',
                'abstraction', 'extraRules', 'noUndo', 'boss',
              ] as Mechanic[]).map((m) => (
                <View
                  key={m}
                  style={[
                    galleryStyles.mechanicChip,
                    m === 'boss' && galleryStyles.mechanicChipBoss,
                  ]}
                >
                  <Text style={[
                    galleryStyles.mechanicChipText,
                    m === 'boss' && galleryStyles.mechanicChipTextBoss,
                  ]}>
                    {humanizeMechanic(m)}
                  </Text>
                </View>
              ))}
            </View>
          </Variant>
        </Section>

        <Section title="Level row">
          <Variant label="current">
            <LevelRowDemo level={3} label="Veteran" mechanics={['timePressure']} state="current" />
          </Variant>
          <Variant label="unlocked, not current">
            <LevelRowDemo level={2} label="Cadet" mechanics={['extraRules']} state="unlocked" />
          </Variant>
          <Variant label="locked">
            <LevelRowDemo level={5} label="Grandmaster" mechanics={['timePressure', 'extraRules']} state="locked" />
          </Variant>
          <Variant label="boss (locked)">
            <LevelRowDemo level={6} label="Boss: Lightning Round" mechanics={['boss', 'timePressure']} state="locked" isBoss />
          </Variant>
        </Section>

        <Section title="Unlock progress block">
          <Variant label="42% · two blockers">
            <UnlockProgressDemo
              title="Next: Reverser"
              percent={0.42}
              blockers={['1/3 sessions', '80/85% accuracy']}
            />
          </Variant>
          <Variant label="100% · no blockers">
            <UnlockProgressDemo title="Next: Boss: Lightning Round" percent={1} blockers={[]} />
          </Variant>
        </Section>

        <Section title="Closest-to-unlock card">
          <ClosestToUnlockDemo />
        </Section>

        <Section title="Boss banner (countdown)">
          <BossBannerDemo />
        </Section>

        {/* ── New utilities ─────────────────────────────────────────────── */}
        <Section title="Progress chart data">
          <ProgressChartDemo />
        </Section>

        <Section title="Rusty skill nudges">
          <RustySkillsDemo />
        </Section>

        <Section title="Mastery summary">
          <MasterySummaryDemo />
        </Section>
      </ScrollView>
    </View>
  );
}

// ─── Level-system demo subcomponents ───────────────────────────────────────────

function LevelRowDemo({
  level,
  label,
  mechanics,
  state,
  isBoss,
}: {
  level: number;
  label: string;
  mechanics: Mechanic[];
  state: 'current' | 'unlocked' | 'locked';
  isBoss?: boolean;
}) {
  return (
    <View
      style={[
        galleryStyles.levelRow,
        state === 'current' && galleryStyles.levelRowCurrent,
        state === 'locked' && galleryStyles.levelRowLocked,
      ]}
    >
      <View style={galleryStyles.levelNumberBadge}>
        <Text style={galleryStyles.levelNumberText}>{level}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[galleryStyles.levelLabel, state === 'locked' && { color: Colors.textMuted }]}>
          {label}
          {isBoss ? ' 👑' : ''}
        </Text>
        {mechanics.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
            {mechanics.map((m) => (
              <View
                key={m}
                style={[
                  galleryStyles.mechanicChip,
                  m === 'boss' && galleryStyles.mechanicChipBoss,
                ]}
              >
                <Text style={[
                  galleryStyles.mechanicChipText,
                  m === 'boss' && galleryStyles.mechanicChipTextBoss,
                ]}>
                  {humanizeMechanic(m)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
      {state === 'current' && (
        <View style={galleryStyles.currentBadge}>
          <Text style={galleryStyles.currentBadgeText}>Current</Text>
        </View>
      )}
      {state === 'locked' && <Text style={{ fontSize: 18 }}>🔒</Text>}
    </View>
  );
}

function UnlockProgressDemo({
  title,
  percent,
  blockers,
}: {
  title: string;
  percent: number;
  blockers: string[];
}) {
  return (
    <View style={galleryStyles.unlockProgress}>
      <View style={galleryStyles.unlockHeader}>
        <Text style={galleryStyles.unlockTitle}>{title}</Text>
        <Text style={galleryStyles.unlockPct}>{Math.round(percent * 100)}%</Text>
      </View>
      <ProgressBar progress={percent} animated={false} color={Colors.primaryText} height={6} />
      {blockers.length > 0 && (
        <Text style={galleryStyles.unlockBlockers}>{blockers.join(' · ')}</Text>
      )}
    </View>
  );
}

function ClosestToUnlockDemo() {
  const top = multiplicationProgression.levels[4]; // Grandmaster
  return (
    <View style={galleryStyles.closestCard}>
      <Text style={{ fontSize: 28 }}>🔓</Text>
      <View style={{ flex: 1 }}>
        <Text style={galleryStyles.closestEyebrow}>CLOSEST TO UNLOCK</Text>
        <Text style={galleryStyles.closestTitle}>Times Tables · {top.label}</Text>
        <View style={galleryStyles.closestProgressTrack}>
          <View style={[galleryStyles.closestProgressFill, { width: '83%' }]} />
        </View>
        <Text style={galleryStyles.closestBlockers}>2/4 sessions · 88/90% accuracy</Text>
      </View>
      <Text style={galleryStyles.closestChevron}>›</Text>
    </View>
  );
}

function BossBannerDemo() {
  return (
    <View style={galleryStyles.bossSurface}>
      <View style={galleryStyles.bossBanner}>
        <Text style={galleryStyles.bossBannerText}>👑 BOSS ROUND</Text>
      </View>
      <Text style={galleryStyles.bossCountdownNumber}>2</Text>
      <Text style={galleryStyles.bossSub}>Times Tables</Text>
      <View style={galleryStyles.bossPill}>
        <Text style={galleryStyles.bossPillText}>Boss: Lightning Round</Text>
      </View>
    </View>
  );
}

function ProgressChartDemo() {
  const data = useMemo(makeMockProgressChart, []);
  return (
    <Card variant="elevated">
      <View style={{ gap: 6, padding: Spacing.sm }}>
        <Text style={{ fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: Colors.textMuted, letterSpacing: 0.5 }}>
          WEEKLY PROGRESS (8 WEEKS)
        </Text>
        {data.map((w) => (
          <View key={w.weekStart} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 11, color: Colors.textSecondary, width: 48 }}>{w.weekLabel}</Text>
            <View style={{ flex: 1, height: 10, backgroundColor: Colors.surfaceAlt, borderRadius: 5, overflow: 'hidden' }}>
              <View style={{ height: 10, width: `${Math.min(100, w.sessionsPlayed * 10)}%`, backgroundColor: Colors.primary, borderRadius: 5 }} />
            </View>
            <Text style={{ fontSize: 10, color: Colors.textMuted, width: 52, textAlign: 'right' }}>
              {w.sessionsPlayed}s · {Math.round(w.avgAccuracy * 100)}%
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function RustySkillsDemo() {
  const skills = useMemo(makeMockRustySkills, []);
  return (
    <View style={{ gap: 8 }}>
      {skills.map((s) => (
        <View key={s.exerciseType} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: 10, borderRadius: Radius.md, backgroundColor: Colors.surfaceAlt, borderWidth: 1, borderColor: Colors.border }}>
          <Text style={{ fontSize: 22 }}>{s.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.text }}>{s.title}</Text>
            <Text style={{ fontSize: FontSize.xs, color: Colors.textSecondary }}>
              Level {s.currentLevel} · {s.daysSinceLastPlay} days idle
            </Text>
          </View>
          <Text style={{ fontSize: FontSize.xs, color: Colors.warningText, fontWeight: FontWeight.bold }}>Rusty</Text>
        </View>
      ))}
    </View>
  );
}

function MasterySummaryDemo() {
  const summary = useMemo(() => {
    const mockSessions = Array.from({ length: 40 }, (_, i) => ({
      exerciseType: (['multiplication', 'memory-sequence', 'spelling', 'pattern', 'stroop'] as const)[i % 5],
      isBossRound: i % 10 === 0,
      hintsUsed: i % 3 === 0 ? 0 : 1,
      accuracy: 0.75 + Math.random() * 0.2,
    }));
    const mockLevels = {
      multiplication: { highestUnlocked: 4, currentLevel: 4 },
      'memory-sequence': { highestUnlocked: 3, currentLevel: 3 },
      spelling: { highestUnlocked: 5, currentLevel: 5 },
      pattern: { highestUnlocked: 2, currentLevel: 2 },
      stroop: { highestUnlocked: 3, currentLevel: 3 },
    } as any;
    return buildMasterySummary(mockSessions, mockLevels);
  }, []);
  return (
    <Card variant="elevated">
      <View style={{ gap: 8, padding: Spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.text }}>
            Levels: {summary.totalLevelsUnlocked}/{summary.totalLevelsAvailable}
          </Text>
          <Text style={{ fontSize: FontSize.xs, color: Colors.textSecondary }}>
            Boss: {summary.bossSessions} · No-hint: {summary.noHintSessions}
          </Text>
        </View>
        <ProgressBar
          progress={summary.totalLevelsAvailable > 0 ? summary.totalLevelsUnlocked / summary.totalLevelsAvailable : 0}
          showPercent
          animated={false}
          color={Colors.successText}
          height={8}
        />
        {summary.rows.slice(0, 4).map((r) => (
          <View key={r.exerciseType} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: FontSize.xs, color: Colors.text }}>{r.exerciseType}</Text>
            <Text style={{ fontSize: FontSize.xs, color: Colors.textSecondary }}>
              L{r.highestUnlocked}/{r.totalLevels} · {Math.round(r.fractionUnlocked * 100)}%
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const galleryStyles = StyleSheet.create({
  mechanicChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  mechanicChipBoss: { backgroundColor: Colors.warningLight, borderColor: Colors.warning },
  mechanicChipText: { fontSize: 10, fontWeight: FontWeight.semibold, color: Colors.textSecondary },
  mechanicChipTextBoss: { color: Colors.warningText },

  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  levelRowCurrent: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  levelRowLocked: { opacity: 0.5 },
  levelNumberBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelNumberText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.text },
  levelLabel: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  currentBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  currentBadgeText: { fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white },

  unlockProgress: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 6,
  },
  unlockHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  unlockTitle: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.text },
  unlockPct: { fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: Colors.primaryText },
  unlockBlockers: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4 },

  closestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.successLight,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1.5,
    borderColor: `${Colors.success}40`,
  },
  closestEyebrow: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.successText,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  closestTitle: { fontSize: FontSize.md, fontWeight: FontWeight.extrabold, color: Colors.text },
  closestProgressTrack: {
    marginTop: 6,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  closestProgressFill: { height: 5, backgroundColor: Colors.success },
  closestBlockers: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4 },
  closestChevron: { fontSize: 28, color: Colors.successText, fontWeight: FontWeight.bold },

  bossSurface: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.warningStrong,
    gap: 8,
  },
  bossBanner: {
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
  bossCountdownNumber: { fontSize: 64, fontWeight: FontWeight.extrabold, color: Colors.white },
  bossSub: { fontSize: FontSize.md, color: 'rgba(255,255,255,0.9)' },
  bossPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  bossPillText: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.white },
});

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
