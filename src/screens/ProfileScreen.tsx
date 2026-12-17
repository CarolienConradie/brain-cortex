import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Share,
  Switch,
  Animated,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { reloadAppAsync } from 'expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { useAuthStore } from '../store/authStore';
import { useMistakeStore } from '../store/mistakeStore';
import { useRestDay } from '../hooks/useRestDay';
import { useSettingsStore } from '../store/settingsStore';
import {
  ensureNotificationPermission,
  scheduleDailyReminder,
  cancelDailyReminder,
} from '../services/notifications';
import { suggestReminderHour } from '../utils/analyticsHelpers';
import {
  useProgressStore,
  getLevelProgress,
  ACHIEVEMENTS,
  ACHIEVEMENT_ORDER,
} from '../store/progressStore';
import { useEventLogStore } from '../store/eventLogStore';
import { toQuestionsCsv, toSessionsJson, exportSummary } from '../utils/exportData';
import {
  Colors,
  FontSize,
  FontWeight,
  Spacing,
  Radius,
  Shadow,
  DomainText,
  RARITY_COLORS,
} from '../constants/theme';
import Card from '../components/Card';
import ConfirmModal from '../components/ConfirmModal';
import ProgressBar from '../components/ProgressBar';
import TrainingCalendar from '../components/TrainingCalendar';
import { DOMAIN_META, DOMAIN_ORDER } from '../constants/domains';
import { buildMasterySummary, MasteryRow } from '../utils/masterySummary';
import { buildWeeklyProgress } from '../utils/progressChart';
import { getEngine } from '../utils/engines';
import { useEntranceAnimation } from '../utils/animations';
import { IS_DEMO_BUILD } from '../config/appMode';
import { todayStr } from '../store/progress/dates';
import {
  THEME_PREFERENCE_KEY,
  ThemePreference,
  themePreference,
} from '../constants/appearance';

const APPEARANCE_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Match phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** The weekly check-in comes round every 7 days. Returns 0 when it is due. */
function checkInDaysLeft(lastDate: string | null, today: string): number {
  if (!lastDate) return 0;
  const days = Math.floor((Date.parse(today) - Date.parse(lastDate)) / 86_400_000);
  return Math.max(0, 7 - days);
}

/**
 * Styles are built once at load from the active palette, so a new appearance
 * takes effect by reloading the same bundle.
 */
async function saveAppearance(next: ThemePreference): Promise<void> {
  await AsyncStorage.setItem(THEME_PREFERENCE_KEY, next).catch(() => {});
  if (Platform.OS === 'web') window.location.reload();
  else await reloadAppAsync('Appearance changed');
}

const REMINDER_PRESETS: { label: string; hour: number }[] = [
  { label: 'Morning', hour: 9 },
  { label: 'Midday', hour: 13 },
  { label: 'Evening', hour: 19 },
  { label: 'Night', hour: 21 },
];

function formatHour(h: number): string {
  if (h === 0) return '12:00 AM';
  if (h === 12) return '12:00 PM';
  return h < 12 ? `${h}:00 AM` : `${h - 12}:00 PM`;
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const cloudSyncError = useAuthStore((s) => s.cloudSyncError);
  const mistakeCount = useMistakeStore((s) => s.mistakes.length);

  const sessions = useEventLogStore((s) => s.sessions);

  const handleExport = (format: 'csv' | 'json') => {
    if (sessions.length === 0) {
      Alert.alert('No data yet', 'Play a few sessions, then export your training data.');
      return;
    }
    const data = format === 'csv' ? toQuestionsCsv(sessions) : toSessionsJson(sessions);
    Share.share({ message: data }).catch(() => {});
  };
  const {
    xp,
    level,
    brainScore,
    streak,
    recoveryShields,
    totalExercisesCompleted,
    bestAccuracy,
    fastestAvgResponseTimeMs,
    unlockedAchievements,
    domains,
    baselineScores,
    sessionHistory,
    exerciseLevels,
    researchConsent,
    setResearchConsent,
    lastBenchmarkDate,
  } = useProgressStore();
  const daysToCheckIn = checkInDaysLeft(lastBenchmarkDate, todayStr());
  const appearance = themePreference();

  // Rest days. `canRest` is false once you've trained or rested today, so the
  // button can never quietly spend a shield you didn't need.
  const { canRest, takeRestDay } = useRestDay();
  const restDayCta = recoveryShields === 0
    ? 'Train 7 days in a row to bank one'
    : canRest
      ? 'Take a rest day'
      : "Today is already covered";
  const restDayLabel = canRest
    ? 'Take a rest day, spending one streak shield'
    : restDayCta;

  // Spending a shield is irreversible for the day, so it asks first.
  const [confirmRest, setConfirmRest] = React.useState(false);

  // Aggregate mastery across every registered progression, feeds the
  // "Mastery" section below.
  const masterySummary = React.useMemo(
    () => buildMasterySummary(sessionHistory, exerciseLevels),
    [sessionHistory, exerciseLevels],
  );

  const weeklyProgress = React.useMemo(
    () => buildWeeklyProgress(sessionHistory, 8),
    [sessionHistory],
  );
  const maxSessions = Math.max(1, ...weeklyProgress.map((w) => w.sessionsPlayed));

  const {
    reminderEnabled,
    reminderHour,
    setReminderEnabled,
    setReminderHour,
    soundEnabled,
    hapticsEnabled,
    setSoundEnabled,
    setHapticsEnabled,
  } = useSettingsStore();
  const suggestedHour = suggestReminderHour(sessionHistory);
  const effectiveHour = reminderHour ?? suggestedHour;

  const levelProgress = getLevelProgress(xp);
  const unlockedIds = new Set(unlockedAchievements.map((a) => a.id));

  const onToggleReminder = async (value: boolean) => {
    if (value) {
      const ok = await ensureNotificationPermission();
      if (!ok) {
        Alert.alert(
          'Notifications are off',
          'Enable notifications for Brain Cortex in your device settings to get daily reminders.'
        );
        return;
      }
      await scheduleDailyReminder(effectiveHour);
      setReminderEnabled(true);
    } else {
      await cancelDailyReminder();
      setReminderEnabled(false);
    }
  };

  const onPickHour = async (hour: number) => {
    setReminderHour(hour);
    if (reminderEnabled) await scheduleDailyReminder(hour);
  };

  const handleShare = () => {
    const lines = [
      `🧠 My Brain Cortex progress`,
      `Level ${level} · Brain score ${brainScore}/100`,
      streak > 0 ? `🔥 ${streak}-day streak` : null,
      `${totalExercisesCompleted} exercises trained`,
    ].filter(Boolean);
    Share.share({ message: lines.join('\n') }).catch(() => {});
  };

  // Was an Alert, which does nothing at all on the web build, you tapped
  // Sign Out and the app ignored you.
  const [confirmLogout, setConfirmLogout] = React.useState(false);
  const handleLogout = () => setConfirmLogout(true);

  const profileAnim = useEntranceAnimation(0);
  const statsAnim = useEntranceAnimation(200);
  const calendarAnim = useEntranceAnimation(300);
  const domainsAnim = useEntranceAnimation(400);
  const masteryAnim = useEntranceAnimation(500);
  const achievementsAnim = useEntranceAnimation(600);
  const reminderAnim = useEntranceAnimation(700);

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Avatar & name */}
      <Animated.View style={[styles.profileHeader, profileAnim]}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>
            {user?.name?.charAt(0).toUpperCase() ?? 'U'}
          </Text>
        </View>
        <Text style={styles.userName}>{user?.name ?? 'Trainer'}</Text>
        <Text style={styles.userEmail}>{user?.email}</Text>
        <View style={styles.levelBadge}>
          <Text style={styles.levelText}>⭐ Level {level}</Text>
        </View>
        {recoveryShields > 0 && (
          <View style={styles.shieldBadge}>
            <Text style={styles.shieldText}>🛡️ {recoveryShields} streak shield{recoveryShields > 1 ? 's' : ''}</Text>
          </View>
        )}
      </Animated.View>

      {/* XP Progress */}
      <Card variant="elevated" style={styles.xpCard} animated animationDelay={100}>
        <View style={styles.xpRow}>
          <Text style={styles.xpLabel}>Progress to Level {level + 1}</Text>
          <Text style={styles.xpValue}>
            {levelProgress.xpInLevel.toLocaleString()} / {levelProgress.xpNeeded.toLocaleString()} XP
          </Text>
        </View>
        <View style={{ marginTop: Spacing.sm }}>
          <ProgressBar
            progress={levelProgress.progress}
            color={Colors.accentText}
            trackColor={Colors.accentLight}
            height={10}
            animated
            showPercent
          />
        </View>
        <Text style={styles.xpTotal}>Total XP: {xp.toLocaleString()}</Text>
      </Card>

      {/* Stats grid */}
      <Animated.View style={[styles.statsGrid, statsAnim]}>
        <StatCard icon="🧠" label="Brain Score" value={`${brainScore}`} suffix="/100" />
        <StatCard icon="🔥" label="Day Streak" value={`${streak}`} suffix=" days" />
        <StatCard icon="💪" label="Exercises" value={`${totalExercisesCompleted}`} suffix=" done" />
        <StatCard
          icon="🎯"
          label="Best Accuracy"
          value={bestAccuracy > 0 ? `${Math.round(bestAccuracy * 100)}` : '-'}
          suffix={bestAccuracy > 0 ? '%' : ''}
        />
        <StatCard icon="⭐" label="Level" value={`${level}`} suffix="" />
        <StatCard
          icon="⚡"
          label="Fastest Avg"
          value={fastestAvgResponseTimeMs > 0 ? `${(fastestAvgResponseTimeMs / 1000).toFixed(1)}` : '-'}
          suffix={fastestAvgResponseTimeMs > 0 ? 's' : ''}
        />
      </Animated.View>

      {/* Training calendar */}
      <Animated.View style={[styles.sectionHeader, calendarAnim]}>
        <Text style={styles.sectionTitle}>📅 Training Calendar</Text>
      </Animated.View>
      <Card variant="elevated" style={styles.calendarCard}>
        <TrainingCalendar history={sessionHistory} />
      </Card>

      {/* Weekly activity chart */}
      {weeklyProgress.some((w) => w.sessionsPlayed > 0) && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>📈 Weekly Activity</Text>
          </View>
          <Card variant="elevated" style={styles.chartCard} padding="lg">
            <View style={chartStyles.barRow}>
              {weeklyProgress.map((w, i) => {
                const height = Math.max(4, (w.sessionsPlayed / maxSessions) * 80);
                const accent = w.sessionsPlayed > 0
                  ? (w.avgAccuracy >= 0.85 ? Colors.success : w.avgAccuracy >= 0.7 ? Colors.primary : Colors.warning)
                  : Colors.surfaceAlt;
                return (
                  <View key={i} style={chartStyles.barCol}>
                    <Text style={chartStyles.barCount}>{w.sessionsPlayed || ''}</Text>
                    <View style={[chartStyles.bar, { height, backgroundColor: accent }]} />
                    <Text style={chartStyles.barLabel}>{w.weekLabel}</Text>
                  </View>
                );
              })}
            </View>
            <View style={chartStyles.legend}>
              <View style={chartStyles.legendItem}>
                <View style={[chartStyles.legendDot, { backgroundColor: Colors.success }]} />
                <Text style={chartStyles.legendText}>85%+</Text>
              </View>
              <View style={chartStyles.legendItem}>
                <View style={[chartStyles.legendDot, { backgroundColor: Colors.primary }]} />
                <Text style={chartStyles.legendText}>70-84%</Text>
              </View>
              <View style={chartStyles.legendItem}>
                <View style={[chartStyles.legendDot, { backgroundColor: Colors.warning }]} />
                <Text style={chartStyles.legendText}>&lt;70%</Text>
              </View>
            </View>
          </Card>
        </>
      )}

      {/* Cognitive profile */}
        <Animated.View style={[styles.sectionHeader, domainsAnim]}>
          <Text style={styles.sectionTitle}>🧩 Cognitive Profile</Text>
        </Animated.View>
        <Animated.View style={[styles.domainGrid, domainsAnim]}>
          {DOMAIN_ORDER.map((d) => {
            const stat = domains[d];
            const meta = DOMAIN_META[d];
            const played = stat.sessions > 0 || baselineScores[d] != null;
            return (
              <View key={d} style={[styles.domainCard, !played && styles.domainCardLocked]}>
                <Text style={[styles.domainIcon, !played && styles.iconLocked]}>{meta.icon}</Text>
                <Text style={styles.domainLabel}>{meta.label}</Text>
                {played ? (
                  <>
                    <Text style={[styles.domainScore, { color: DomainText[d] }]}>
                      {stat.score}
                      <Text style={styles.domainScoreMax}>/100</Text>
                    </Text>
                    <View style={styles.domainTrack}>
                      <View style={[styles.domainFill, { width: `${stat.score}%`, backgroundColor: meta.color }]} />
                    </View>
                  </>
                ) : (
                  <View style={styles.soonBadge}>
                    <Text style={styles.soonText}>Coming soon</Text>
                  </View>
                )}
              </View>
            );
          })}
        </Animated.View>

      {/* Mastery, per-exercise level climb across every progression */}
      {masterySummary.totalLevelsAvailable > 0 && (
        <>
          <Animated.View style={[styles.sectionHeader, masteryAnim]}>
            <Text style={styles.sectionTitle}>⛰ Mastery</Text>
            <Text style={styles.sectionCount}>
              {masterySummary.totalLevelsUnlocked}/{masterySummary.totalLevelsAvailable}
            </Text>
          </Animated.View>

          <Card variant="elevated" style={styles.masteryCard} padding="lg">
            <View style={styles.masteryStatsRow}>
              <MasteryStat
                emoji="📈"
                value={`${masterySummary.totalLevelsUnlocked}/${masterySummary.totalLevelsAvailable}`}
                label="Levels"
                color={Colors.primaryText}
              />
              <MasteryStat
                emoji="👑"
                value={String(masterySummary.bossSessions)}
                label="Boss sessions"
                color={Colors.warningText}
              />
              <MasteryStat
                emoji="🚫💡"
                value={String(masterySummary.noHintSessions)}
                label="No-hint clears"
                color={Colors.successText}
              />
            </View>

            {/* Top 5 exercises ranked by progress, keeps the section scannable
                even with 15 progressions in the registry. */}
            <View style={{ marginTop: Spacing.md, gap: Spacing.sm }}>
              {masterySummary.rows.slice(0, 5).map((row) => (
                <MasteryRowView key={row.exerciseType} row={row} />
              ))}
            </View>
          </Card>
        </>
      )}

      {/* Achievements */}
      <Animated.View style={[styles.sectionHeader, achievementsAnim]}>
        <Text style={styles.sectionTitle}>🏆 Achievements</Text>
        <Text style={styles.sectionCount}>
          {unlockedAchievements.length}/{ACHIEVEMENT_ORDER.length}
        </Text>
      </Animated.View>

      <View style={styles.achievementsGrid}>
        {ACHIEVEMENT_ORDER.map((id) => {
          const meta = ACHIEVEMENTS[id];
          const unlocked = unlockedIds.has(id);
          const colors = RARITY_COLORS[meta.rarity];
          return (
            <View
              key={id}
              style={[
                styles.achievementCard,
                unlocked
                  ? { backgroundColor: colors.bg, borderColor: colors.border }
                  : styles.achievementCardLocked,
              ]}
            >
              <Text style={[styles.achievementIcon, !unlocked && styles.iconLocked]}>
                {unlocked ? meta.icon : '🔒'}
              </Text>
              <Text
                style={[
                  styles.achievementTitle,
                  { color: unlocked ? colors.text : Colors.textMuted },
                ]}
                numberOfLines={2}
              >
                {meta.title}
              </Text>
              <Text style={styles.achievementDesc} numberOfLines={2}>
                {meta.description}
              </Text>
              {unlocked && (
                <View style={[styles.rarityBadge, { backgroundColor: colors.border }]}>
                  <Text style={[styles.rarityText, { color: colors.text }]}>
                    {meta.rarity.toUpperCase()}
                  </Text>
                </View>
              )}
            </View>
          );
        })}
      </View>

      <ConfirmModal
        visible={confirmRest}
        title="Take a rest day?"
        message={`This spends one shield and keeps your ${streak}-day streak alive. You'll have ${Math.max(0, recoveryShields - 1)} left.`}
        confirmLabel="Use a shield"
        cancelLabel="Not yet"
        onCancel={() => setConfirmRest(false)}
        onConfirm={() => {
          setConfirmRest(false);
          takeRestDay();
        }}
      />

      <ConfirmModal
        visible={confirmLogout}
        title={IS_DEMO_BUILD ? 'Reset the demo?' : 'Sign out?'}
        message={
          IS_DEMO_BUILD
            ? 'This puts the demo profile back the way it started. Nothing here was saved anywhere else.'
            : 'Your progress is saved to your account and will be here when you sign back in.'
        }
        confirmLabel={IS_DEMO_BUILD ? 'Reset demo' : 'Sign out'}
        destructive
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          logout();
        }}
      />

      {/* Streak shields, what they are, and how to spend one.
          Shields were displayed and auto-spent when you missed a day, but the
          store's proactive `takeRestDay` had no UI at all: you could see them
          accumulate and never deliberately use one. Kept here rather than on
          Home, because Home is where you go to train, offering an opt-out
          before you've started works against the habit the app is for. */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>🛡️ Streak Shields</Text>
      </View>
      <Card variant="elevated" style={styles.reminderCard}>
        <Text style={styles.reminderLabel}>
          {recoveryShields === 0
            ? 'No shields banked yet'
            : `${recoveryShields} shield${recoveryShields > 1 ? 's' : ''} banked`}
        </Text>
        <Text style={styles.reminderSub}>
          You bank one every 7 days in a row. A shield covers a day you don&apos;t
          train, so your streak survives. It's spent automatically if you miss one,
          or deliberately here when you know today isn&apos;t happening.
        </Text>
        <TouchableOpacity
          style={[styles.restBtn, !canRest && styles.restBtnDisabled]}
          onPress={() => setConfirmRest(true)}
          disabled={!canRest}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={restDayLabel}
          accessibilityState={{ disabled: !canRest }}
        >
          <Text style={[styles.restBtnText, !canRest && styles.restBtnTextDisabled]}>
            {restDayCta}
          </Text>
        </TouchableOpacity>
      </Card>

      {/* Daily reminder */}
      <Animated.View style={[styles.sectionHeader, reminderAnim]}>
        <Text style={styles.sectionTitle}>🔔 Daily Reminder</Text>
      </Animated.View>
      <Card variant="elevated" style={styles.reminderCard}>
        <View style={styles.reminderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderLabel}>Daily training reminder</Text>
            <Text style={styles.reminderSub}>
              {reminderEnabled
                ? `Every day at ${formatHour(effectiveHour)}`
                : `Suggested time: ${formatHour(suggestedHour)}`}
            </Text>
          </View>
          <Switch
            value={reminderEnabled}
            onValueChange={onToggleReminder}
            trackColor={{ true: Colors.primary, false: Colors.border }}
          />
        </View>
        {reminderEnabled && (
          <View style={styles.presetRow}>
            {REMINDER_PRESETS.map((p) => {
              const active = effectiveHour === p.hour;
              return (
                <TouchableOpacity
                  key={p.hour}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  onPress={() => onPickHour(p.hour)}
                  accessibilityRole="radio"
                  accessibilityLabel={`Remind me at ${p.label}`}
                  accessibilityState={{ selected: active }}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>{p.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </Card>

      {/* Sound & Haptics */}
      <Animated.View style={[styles.sectionHeader, reminderAnim]}>
        <Text style={styles.sectionTitle}>🎧 Sound & Haptics</Text>
      </Animated.View>
      <Card variant="elevated" style={styles.reminderCard}>
        <View style={styles.reminderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderLabel}>Sound effects</Text>
            <Text style={styles.reminderSub}>Play sounds for correct answers, level ups, and more</Text>
          </View>
          <Switch
            value={soundEnabled}
            onValueChange={setSoundEnabled}
            trackColor={{ true: Colors.primary, false: Colors.border }}
          />
        </View>
        <View style={[styles.reminderRow, { marginTop: Spacing.md }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderLabel}>Haptic feedback</Text>
            <Text style={styles.reminderSub}>Vibrate on interactions and results</Text>
          </View>
          <Switch
            value={hapticsEnabled}
            onValueChange={setHapticsEnabled}
            trackColor={{ true: Colors.primary, false: Colors.border }}
          />
        </View>
      </Card>

      {/* Training data export */}
      <Animated.View style={[styles.sectionHeader, reminderAnim]}>
        <Text style={styles.sectionTitle}>📊 Training Data</Text>
      </Animated.View>
      <Text style={styles.dataNote}>{exportSummary(sessions)}</Text>
      <View style={styles.dataRow}>
        <TouchableOpacity style={styles.dataBtn} onPress={() => handleExport('csv')}
        accessibilityRole="button"
        accessibilityLabel="Export your training data as CSV" activeOpacity={0.85}>
          <Text style={styles.dataBtnText}>Export CSV</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.dataBtn} onPress={() => handleExport('json')}
        accessibilityRole="button"
        accessibilityLabel="Export your training data as JSON" activeOpacity={0.85}>
          <Text style={styles.dataBtnText}>Export JSON</Text>
        </TouchableOpacity>
      </View>

      {/* Research opt-in */}
      <Card variant="elevated" style={styles.reminderCard}>
        <View style={styles.reminderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderLabel}>Contribute to research</Text>
            <Text style={styles.reminderSub}>
              Share your session data to help study how training improves over time. It's linked to your account id, not your name or email. Off by default; turning it off stops new sessions being shared.
            </Text>
          </View>
          <Switch
            value={researchConsent}
            onValueChange={setResearchConsent}
            trackColor={{ true: Colors.primary, false: Colors.border }}
          />
        </View>
      </Card>

      {/* Appearance */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>🌗 Appearance</Text>
      </View>
      <Card variant="elevated" style={styles.reminderCard}>
        <View style={styles.appearanceRow} accessibilityRole="radiogroup">
          {APPEARANCE_OPTIONS.map((opt) => {
            const selected = appearance === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[styles.appearanceOption, selected && styles.appearanceOptionSelected]}
                onPress={() => {
                  if (!selected) void saveAppearance(opt.value);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`Appearance: ${opt.label}`}
                activeOpacity={0.85}
              >
                <Text style={[styles.appearanceText, selected && styles.appearanceTextSelected]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.reminderSub}>The app reloads to switch. Your progress stays put.</Text>
      </Card>

      {/* The weekly check-in: the same fixed tasks at the same level, so
          week-on-week speed is a clean comparison. Kept off Home to keep it
          uncluttered; this is its only way in. */}
      <TouchableOpacity
        style={styles.checkInBtn}
        onPress={() => navigation.navigate('Benchmark')}
        accessibilityRole="button"
        accessibilityLabel={
          daysToCheckIn === 0
            ? 'Weekly check-in, due now'
            : `Weekly check-in, next one in ${daysToCheckIn} day${daysToCheckIn === 1 ? '' : 's'}`
        }
        activeOpacity={0.85}
      >
        <Text style={styles.brainHealthIcon}>📏</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.checkInTitle}>Weekly check-in</Text>
          <Text style={styles.brainHealthSub}>
            {daysToCheckIn === 0
              ? 'Due now: about 3 minutes, same tasks every week'
              : `Next one in ${daysToCheckIn} day${daysToCheckIn === 1 ? '' : 's'}. You can still run it early.`}
          </Text>
        </View>
        <Text style={styles.checkInChevron}>›</Text>
      </TouchableOpacity>

      {/* Questions you've missed. Recorded since day one; until now, never
          shown to anyone. */}
      <TouchableOpacity
        style={styles.mistakesBtn}
        onPress={() => navigation.navigate('Mistakes')}
        accessibilityRole="button"
        accessibilityLabel={mistakeCount === 0 ? 'Your mistakes, nothing to review' : `Review ${mistakeCount} missed questions`}
        activeOpacity={0.85}
      >
        <Text style={styles.brainHealthIcon}>🔁</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.mistakesTitle}>Your mistakes</Text>
          <Text style={styles.brainHealthSub}>
            {mistakeCount === 0
              ? 'Nothing to review right now'
              : `${mistakeCount} to work through: recall, then check yourself`}
          </Text>
        </View>
        <Text style={styles.mistakesChevron}>›</Text>
      </TouchableOpacity>

      {/* What helps your brain, the honest evidence section. */}
      <TouchableOpacity
        style={styles.brainHealthBtn}
        onPress={() => navigation.navigate('BrainHealth')}
        accessibilityRole="button"
        accessibilityLabel="What helps your brain: the evidence"
        activeOpacity={0.85}
      >
        <Text style={styles.brainHealthIcon}>🧠</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.brainHealthTitle}>What helps your brain</Text>
          <Text style={styles.brainHealthSub}>
            What training here does and doesn't do, and what the evidence backs
          </Text>
        </View>
        <Text style={styles.brainHealthChevron}>›</Text>
      </TouchableOpacity>

      {/* Share */}
      <TouchableOpacity style={styles.shareBtn} onPress={handleShare}
      accessibilityRole="button"
      accessibilityLabel="Share your progress" activeOpacity={0.85}>
        <Text style={styles.shareText}>📤 Share my progress</Text>
      </TouchableOpacity>

      {/* Dev-only: component gallery + sync status */}
      {__DEV__ && (
        <TouchableOpacity style={styles.devBtn} onPress={() => navigation.navigate('Gallery')}
        accessibilityRole="button"
        accessibilityLabel="Open the component gallery" activeOpacity={0.85}>
          <Text style={styles.devBtnText}>🎨 Component Gallery (dev)</Text>
        </TouchableOpacity>
      )}
      {__DEV__ && (
        <Text style={[styles.devSyncText, cloudSyncError && styles.devSyncError]}>
          {cloudSyncError ? `⚠️ Cloud sync: ${cloudSyncError}` : '☁️ Cloud sync OK'}
        </Text>
      )}

      {/* Sign out, or, in the public demo build, start the demo over */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}
      accessibilityRole="button"
      accessibilityLabel={IS_DEMO_BUILD ? 'Reset the demo profile' : 'Sign out of your account'}
      activeOpacity={0.8}>
        <Text style={styles.logoutText}>{IS_DEMO_BUILD ? 'Reset Demo' : 'Sign Out'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function StatCard({
  icon,
  label,
  value,
  suffix,
}: {
  icon: string;
  label: string;
  value: string;
  suffix: string;
}) {
  return (
    <Card variant="elevated" style={statStyles.card} padding="md">
      <Text style={statStyles.icon}>{icon}</Text>
      <Text style={statStyles.value}>
        {value}
        <Text style={statStyles.suffix}>{suffix}</Text>
      </Text>
      <Text style={statStyles.label}>{label}</Text>
    </Card>
  );
}

function MasteryStat({
  emoji,
  value,
  label,
  color,
}: {
  emoji: string;
  value: string;
  label: string;
  color: string;
}) {
  return (
    <View style={masteryStyles.stat}>
      <Text style={masteryStyles.statEmoji}>{emoji}</Text>
      <Text style={[masteryStyles.statValue, { color }]}>{value}</Text>
      <Text style={masteryStyles.statLabel}>{label}</Text>
    </View>
  );
}

function MasteryRowView({ row }: { row: MasteryRow }) {
  const engine = getEngine(row.exerciseType);
  const domainMeta = DOMAIN_META[engine.meta.domain];
  const topLevel = row.progression.levels[row.highestUnlocked - 1];
  const isTop = row.highestUnlocked >= row.totalLevels;
  return (
    <View style={masteryStyles.row}>
      <View style={[masteryStyles.rowIcon, { backgroundColor: `${domainMeta.color}18` }]}>
        <Text style={masteryStyles.rowIconText}>{engine.meta.icon}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={masteryStyles.rowTitleRow}>
          <Text style={masteryStyles.rowTitle} numberOfLines={1}>
            {engine.meta.title}
          </Text>
          <Text style={[masteryStyles.rowLevel, { color: isTop ? Colors.successText : Colors.textSecondary }]}>
            L{row.highestUnlocked}/{row.totalLevels}
            {topLevel?.isBoss && isTop ? ' 👑' : ''}
          </Text>
        </View>
        <View style={masteryStyles.rowTrack}>
          <View
            style={[
              masteryStyles.rowFill,
              { width: `${Math.round(row.fractionUnlocked * 100)}%`, backgroundColor: domainMeta.color },
            ]}
          />
        </View>
        {(row.bossSessions > 0 || row.noHintSessions > 0) && (
          <Text style={masteryStyles.rowBadges}>
            {row.bossSessions > 0 ? `👑 ${row.bossSessions}` : ''}
            {row.bossSessions > 0 && row.noHintSessions > 0 ? '  ·  ' : ''}
            {row.hasHintMechanic && row.noHintSessions > 0 ? `🚫💡 ${row.noHintSessions}` : ''}
          </Text>
        )}
      </View>
    </View>
  );
}

const masteryStyles = StyleSheet.create({
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statEmoji: { fontSize: 22 },
  statValue: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold },
  statLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconText: { fontSize: 20 },
  rowTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowTitle: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text, flex: 1, marginRight: Spacing.sm },
  rowLevel: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  rowTrack: { height: 5, borderRadius: 3, backgroundColor: Colors.surfaceAlt, overflow: 'hidden' },
  rowFill: { height: 5 },
  rowBadges: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
});

const styles = StyleSheet.create({
  restBtn: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
  },
  restBtnDisabled: { backgroundColor: Colors.surfaceAlt },
  restBtnText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.primaryDark },
  restBtnTextDisabled: { color: Colors.textMuted },

  appearanceRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm },
  appearanceOption: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  appearanceOptionSelected: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  appearanceText: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textSecondary },
  appearanceTextSelected: { color: Colors.primaryText, fontWeight: FontWeight.bold },

  checkInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.lg,
    marginBottom: Spacing.sm,
  },
  checkInTitle: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.primaryText },
  checkInChevron: { fontSize: 24, color: Colors.primaryText },

  mistakesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.warningLight,
    borderRadius: Radius.lg,
  },
  mistakesTitle: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.warningText },
  mistakesChevron: { fontSize: 24, color: Colors.warningText },

  brainHealthBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.lg,
  },
  brainHealthIcon: { fontSize: 26 },
  brainHealthTitle: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.primaryDark },
  brainHealthSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 1 },
  brainHealthChevron: { fontSize: 24, color: Colors.primaryDark },

  flex: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.md },

  profileHeader: {
    alignItems: 'center',
    marginBottom: Spacing.lg,
    paddingTop: Spacing.md,
    gap: 4,
  },
  avatarCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
    ...Shadow.md,
  },
  avatarText: { fontSize: FontSize.xxxl, fontWeight: FontWeight.extrabold, color: Colors.white },
  userName: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text, letterSpacing: -0.5 },
  userEmail: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  levelBadge: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  levelText: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.primaryText },
  shieldBadge: {
    marginTop: 4,
    backgroundColor: Colors.warningLight,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  shieldText: { fontSize: FontSize.sm, fontWeight: FontWeight.medium, color: Colors.warningText },

  xpCard: { marginBottom: Spacing.md },
  xpRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  xpLabel: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  xpValue: { fontSize: FontSize.sm, fontWeight: FontWeight.medium, color: Colors.accentText },
  xpTotal: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: Spacing.sm, textAlign: 'right' },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  masteryCard: { marginBottom: Spacing.lg },
  masteryStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sectionTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.semibold, color: Colors.text },
  sectionCount: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.primaryText,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },

  domainGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  domainCard: {
    width: '47.5%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: 4,
  },
  domainCardLocked: { backgroundColor: Colors.surfaceAlt },
  domainIcon: { fontSize: 24 },
  domainLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.text },
  domainScore: { fontSize: FontSize.xl, fontWeight: FontWeight.extrabold, marginTop: 2 },
  domainScoreMax: { fontSize: FontSize.xs, fontWeight: FontWeight.medium, color: Colors.textMuted },
  domainTrack: { height: 5, backgroundColor: Colors.surfaceAlt, borderRadius: 3, overflow: 'hidden', marginTop: 4 },
  domainFill: { height: 5, borderRadius: 3 },
  soonBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  soonText: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold, color: Colors.textMuted },

  achievementsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  achievementCard: {
    width: '47.5%',
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    gap: 4,
    alignItems: 'flex-start',
  },
  achievementCardLocked: {
    backgroundColor: Colors.surfaceAlt,
    borderColor: Colors.border,
  },
  achievementIcon: { fontSize: 26, marginBottom: 2 },
  iconLocked: { opacity: 0.4 },
  achievementTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    lineHeight: 18,
  },
  achievementDesc: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    lineHeight: 16,
  },
  rarityBadge: {
    marginTop: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  rarityText: { fontSize: 9, fontWeight: FontWeight.bold, letterSpacing: 0.4 },

  chartCard: { marginBottom: Spacing.md },
  calendarCard: { marginBottom: Spacing.md },
  reminderCard: { marginBottom: Spacing.md },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  reminderLabel: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  reminderSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.md },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceAlt,
  },
  presetChipActive: { backgroundColor: Colors.primary },
  presetText: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textSecondary },
  presetTextActive: { color: Colors.white },
  shareBtn: {
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.full,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  shareText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.primaryText },
  dataNote: { fontSize: FontSize.sm, color: Colors.textSecondary, marginBottom: Spacing.sm },
  dataRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md },
  dataBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.full,
    paddingVertical: 12,
    alignItems: 'center',
  },
  dataBtnText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.text },
  devBtn: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.full,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  devBtnText: { fontSize: FontSize.sm, fontWeight: FontWeight.semibold, color: Colors.textSecondary },
  devSyncText: { fontSize: FontSize.xs, color: Colors.textMuted, textAlign: 'center', marginBottom: Spacing.sm },
  devSyncError: { color: Colors.errorText },
  logoutBtn: {
    backgroundColor: Colors.errorLight,
    borderRadius: Radius.full,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  logoutText: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.errorText },
});

const chartStyles = StyleSheet.create({
  barRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 110, gap: 2 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  bar: { width: '70%', borderRadius: 4, minHeight: 4 },
  barCount: { fontSize: 10, fontWeight: FontWeight.bold, color: Colors.textSecondary },
  barLabel: { fontSize: 9, color: Colors.textMuted, textAlign: 'center' },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.md, marginTop: Spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: FontSize.xs, color: Colors.textSecondary },
});

const statStyles = StyleSheet.create({
  card: { width: '47.5%', alignItems: 'center', gap: 4 },
  icon: { fontSize: 24 },
  value: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text, marginTop: 4 },
  suffix: { fontSize: FontSize.sm, fontWeight: FontWeight.regular, color: Colors.textSecondary },
  label: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: FontWeight.medium },
});
