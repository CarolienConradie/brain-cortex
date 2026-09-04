import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  VictoryChart,
  VictoryBar,
  VictoryLine,
  VictoryArea,
  VictoryAxis,
  VictoryScatter,
} from 'victory-native';
import { useProgressStore, totalStarsForExercise } from '../store/progressStore';
import { getEngineForDomain } from '../utils/engines';
import { useWorkoutStore } from '../store/workoutStore';
import { useFactMasteryStore } from '../store/factMasteryStore';
import { useCalibrationStore } from '../store/calibrationStore';
import { allFacts, masterySummary } from '../utils/factMastery';
import { calibrationRows, describeBand } from '../utils/calibrationSummary';
import { useEventLogStore } from '../store/eventLogStore';
import { buildWeeklySummary } from '../utils/weeklyReport';
import { todayStr } from '../store/progress/dates';
import { ufovThresholdSeries } from '../utils/engines/ufov';
import {
  getLast7DayStats,
  getAccuracyPoints,
  getResponseTimePoints,
  getScorePoints,
  getCategoryBreakdown,
  getWeekSummary,
  getDomainSessionStats,
  getDomainSpeedTrends,
  DayStats,
} from '../utils/analyticsHelpers';
import { getDomainTrends, DomainTrend } from '../utils/insightsEngine';
import { Colors, FontSize, FontWeight, Spacing, Radius } from '../constants/theme';
import { DOMAIN_META, DOMAIN_ORDER } from '../constants/domains';
import {
  COMMUNITY_BENCHMARKS,
  COMMUNITY_AVG_BRAIN_SCORE,
  scoreToPercentile,
  topPercent,
  overallPercentile,
} from '../constants/communityBenchmarks';
import Card from '../components/Card';

// ─── Chart palette ────────────────────────────────────────────────────────────

const CHART_COLORS = {
  score:    Colors.primary,
  accuracy: Colors.accent,
  speed:    Colors.warning,
  category: '#7C3AED',
};

// ─── Shared axis styles ───────────────────────────────────────────────────────

const yAxisStyle = {
  axis: { stroke: Colors.border, strokeWidth: 1 },
  ticks: { stroke: 'transparent' },
  tickLabels: { fontSize: 10, fill: Colors.textSecondary, padding: 6, fontFamily: 'System' },
  grid: { stroke: Colors.border, strokeDasharray: '4,4', strokeWidth: 0.8 },
};

const xAxisStyle = {
  axis: { stroke: Colors.border, strokeWidth: 1 },
  ticks: { stroke: 'transparent' },
  tickLabels: { fontSize: 10, fill: Colors.textSecondary, padding: 8, fontFamily: 'System' },
  grid: { stroke: 'transparent' },
};

const CHART_PAD_BAR = { top: 12, bottom: 44, left: 52, right: 12 };
const CHART_PAD_LINE = { top: 16, bottom: 44, left: 52, right: 16 };
const CHART_H = 196;

// ─── Main screen ─────────────────────────────────────────────────────────────

const FACT_BAND_COLOR = {
  mastered: Colors.success,
  strong: Colors.accent,
  learning: Colors.warning,
  shaky: Colors.error,
  unseen: Colors.surfaceAlt,
} as const;

const FACT_BAND_LABEL = {
  mastered: 'Instant',
  strong: 'Solid',
  learning: 'Learning',
  shaky: 'Missed',
  unseen: 'Not tried',
} as const;

/**
 * A session-over-session trend line.
 *
 * Score, accuracy and the Wide Vision threshold were three near-identical
 * forty-line blocks differing only in colour, y-axis format and domain.
 * Keeping them separate meant any change to the chart style — or a fix to one
 * of them — had to be made three times, and was easy to make twice.
 */
function TrendChart({
  points,
  color,
  width,
  formatY,
  yDomain,
  filled = true,
}: {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  formatY: (t: number) => string;
  /** Fixed y-range, for measures with natural bounds like a percentage. */
  yDomain?: [number, number];
  /**
   * Shade under the line. Off for response time, where the area under the
   * curve carries no meaning — the value is a rate, not a quantity.
   */
  filled?: boolean;
}) {
  return (
    <VictoryChart
      width={width}
      height={CHART_H}
      padding={CHART_PAD_LINE}
      domain={yDomain ? { y: yDomain } : undefined}
    >
      <VictoryAxis tickFormat={(t: number) => `#${t}`} style={xAxisStyle} />
      <VictoryAxis dependentAxis tickFormat={formatY} style={yAxisStyle} tickCount={5} />
      {filled ? (
        <VictoryArea
          data={points}
          style={{ data: { fill: `${color}18`, stroke: color, strokeWidth: 2.5 } }}
          interpolation="catmullRom"
        />
      ) : (
        <VictoryLine
          data={points}
          style={{ data: { stroke: color, strokeWidth: 2.5 } }}
          interpolation="catmullRom"
        />
      )}
      <VictoryScatter
        data={points}
        size={4}
        style={{ data: { fill: Colors.surface, stroke: color, strokeWidth: 2 } }}
      />
    </VictoryChart>
  );
}

/**
 * One measure, this week against last.
 *
 * The delta is the point — a bare "12 sessions" says nothing about whether
 * that is a good week. With no prior week to compare against it stays silent
 * rather than inventing a baseline of zero, which would read as a triumph.
 */
function WeekCompare({
  label,
  now,
  before,
  suffix = '',
}: {
  label: string;
  now: number;
  before: number;
  suffix?: string;
}) {
  const delta = now - before;
  const hasBaseline = before > 0;
  const colour = delta > 0 ? Colors.success : delta < 0 ? Colors.textMuted : Colors.textSecondary;
  return (
    <View style={styles.weeklyCell}>
      <Text style={styles.weeklyValue}>{now}{suffix}</Text>
      <Text style={styles.weeklyLabel}>{label}</Text>
      <Text style={[styles.weeklyDelta, { color: colour }]}>
        {hasBaseline
          ? `${delta > 0 ? '+' : ''}${delta}${suffix} vs last week`
          : 'first week'}
      </Text>
    </View>
  );
}

export default function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const cw = screenWidth - Spacing.md * 2; // chart width = screen minus padding

  const {
    sessionHistory,
    totalExercisesCompleted,
    bestAccuracy,
    fastestAvgResponseTimeMs,
    brainScore,
    streak,
    domains,
    baselineScores,
    bestPerLevel,
    exerciseLevels,
  } = useProgressStore();

  const { workouts } = useWorkoutStore();
  const eventSessions = useEventLogStore((s) => s.sessions);

  const factStats = useFactMasteryStore((s) => s.stats);
  const byLevel = useCalibrationStore((s) => s.byLevel);

  // Times-table grid progress, and where the staircase has settled per exercise.
  const factSummary = useMemo(() => {
    const keys = allFacts();
    const counts = masterySummary(keys, factStats);
    return {
      counts,
      of: keys.length,
      mastered: counts.mastered,
      // Nothing to show until at least one fact has been attempted.
      total: keys.length - counts.unseen,
    };
  }, [factStats]);

  const calibration = useMemo(
    () => calibrationRows({ byLevel, exerciseLevels }),
    [byLevel, exerciseLevels],
  );

  // Threshold trend for Wide Vision. Drawn from the event log rather than
  // session history — it's the only place per-question exposure is kept.
  const ufovPoints = useMemo(
    () => ufovThresholdSeries(eventSessions).map((p, i) => ({ x: i + 1, y: p.thresholdMs })),
    [eventSessions],
  );

  // ── Derived data (memoised) ─────────────────────────────────────────────────
  const dayStats   = useMemo(() => getLast7DayStats(sessionHistory), [sessionHistory]);
  const accPoints  = useMemo(() => getAccuracyPoints(sessionHistory),    [sessionHistory]);
  const rspPoints  = useMemo(() => getResponseTimePoints(sessionHistory), [sessionHistory]);
  const scrPoints  = useMemo(() => getScorePoints(sessionHistory),        [sessionHistory]);
  const catStats   = useMemo(() => getCategoryBreakdown(workouts),        [workouts]);
  const weekSum    = useMemo(() => getWeekSummary(sessionHistory),        [sessionHistory]);
  const weekly     = useMemo(
    () => buildWeeklySummary({ history: sessionHistory, today: todayStr() }),
    [sessionHistory],
  );
  const domainSessionStats = useMemo(() => getDomainSessionStats(sessionHistory), [sessionHistory]);
  const speedTrends = useMemo(() => getDomainSpeedTrends(sessionHistory), [sessionHistory]);

  const accByDomain = useMemo(
    () => Object.fromEntries(domainSessionStats.map((s) => [s.domain, s.avgAccuracy])),
    [domainSessionStats]
  );
  const playedDomains = useMemo(
    () => DOMAIN_ORDER.filter((d) => domains[d].sessions > 0 || baselineScores[d] != null),
    [domains, baselineScores]
  );
  const trendMap = useMemo(() => {
    const m: Record<string, DomainTrend> = {};
    getDomainTrends({ domains, baselineScores, history: sessionHistory, streak }).forEach((t) => {
      m[t.domain] = t;
    });
    return m;
  }, [domains, baselineScores, sessionHistory, streak]);

  const allTimeAvgAcc =
    sessionHistory.length > 0
      ? sessionHistory.reduce((s, r) => s + r.accuracy, 0) / sessionHistory.length
      : 0;
  const allTimeAvgScore =
    sessionHistory.length > 0
      ? Math.round(sessionHistory.reduce((s, r) => s + r.totalScore, 0) / sessionHistory.length)
      : 0;

  const hasLinear = sessionHistory.length >= 2;
  const hasAny    = sessionHistory.length >= 1;

  // Bar chart domain max — at least 1 to avoid empty domain
  const xpMax = Math.max(...dayStats.map((d) => d.xpEarned), 10);
  const catMax = catStats.length > 0 ? Math.max(...catStats.map((c) => c.count), 1) : 1;

  const barW = Math.max(14, Math.min(28, (cw - 64) / 8));

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Analytics</Text>
          {/* Pivot the subhead to a comparison hook when we have enough data
              to compute an overall percentile. Falls back to the original
              copy on fresh accounts so we never assert anything misleading. */}
          {(() => {
            const domainScoreMap = Object.fromEntries(
              DOMAIN_ORDER.map((d) => [d, domains[d]?.score])
            ) as Partial<Record<typeof DOMAIN_ORDER[number], number>>;
            const overall = overallPercentile(domainScoreMap);
            if (overall == null) return <Text style={styles.headerSub}>Your brain performance</Text>;
            const top = topPercent(overall);
            return (
              <Text style={styles.headerSub}>
                Top {top}% overall · community avg {COMMUNITY_AVG_BRAIN_SCORE}
              </Text>
            );
          })()}
        </View>
        <View style={styles.brainScorePill}>
          <Text style={styles.brainScorePillLabel}>🧠</Text>
          <Text style={styles.brainScorePillValue}>{brainScore}</Text>
        </View>
      </View>

      {/* ── Quick summary cards ─────────────────────────────────────────────── */}
      <View style={styles.summaryGrid}>
        <SummaryCard
          icon="🏋️"
          label="Sessions"
          value={totalExercisesCompleted.toString()}
          color={Colors.primaryLight}
          textColor={Colors.primary}
        />
        <SummaryCard
          icon="🎯"
          label="Avg Accuracy"
          value={allTimeAvgAcc > 0 ? `${Math.round(allTimeAvgAcc * 100)}%` : '—'}
          color={Colors.accentLight}
          textColor={Colors.accent}
        />
        <SummaryCard
          icon="⚡"
          label="Avg Score"
          value={allTimeAvgScore > 0 ? allTimeAvgScore.toLocaleString() : '—'}
          color="#FFF4E0"
          textColor={Colors.warning}
        />
        <SummaryCard
          icon="⏱"
          label="Best Time"
          value={fastestAvgResponseTimeMs > 0 ? `${(fastestAvgResponseTimeMs / 1000).toFixed(1)}s` : '—'}
          color="#F3E8FF"
          textColor="#7C3AED"
        />
      </View>

      {/* ── This week card ──────────────────────────────────────────────────── */}
      <Card variant="elevated" style={styles.weekCard}>
        <View style={styles.weekHeader}>
          <Text style={styles.weekTitle}>This Week</Text>
          <Text style={styles.weekRange}>Last 7 days</Text>
        </View>
        <View style={styles.weekStats}>
          <WeekStat value={weekSum.totalSessions.toString()} label="Sessions" />
          <WeekDivider />
          <WeekStat value={weekSum.totalXP.toLocaleString()} label="XP Earned" />
          <WeekDivider />
          <WeekStat
            value={weekSum.avgAccuracy > 0 ? `${Math.round(weekSum.avgAccuracy * 100)}%` : '—'}
            label="Avg Accuracy"
          />
          <WeekDivider />
          <WeekStat value={`${weekSum.activeDays}/7`} label="Active Days" />
        </View>

        {/* 7-day activity dots */}
        <View style={styles.activityRow}>
          {dayStats.map((day, i) => (
            <ActivityDot key={i} day={day} />
          ))}
        </View>
      </Card>

      {/* ── Week in review ───────────────────────────────────────────────────
          Distinct from the card above: that one is "what you did", this is
          "how it compares". The whole report existed already and nothing
          consumed it. */}
      {weekly.sessionsThisWeek + weekly.sessionsLastWeek > 0 && (
        <Card variant="elevated" style={styles.domainCard}>
          <Text style={styles.sectionTitle}>📅 Week in review</Text>
          <Text style={styles.weeklyHeadline}>{weekly.headline}</Text>

          <View style={styles.weeklyRow}>
            <WeekCompare
              label="Sessions"
              now={weekly.sessionsThisWeek}
              before={weekly.sessionsLastWeek}
            />
            <WeekCompare
              label="Minutes"
              now={weekly.minutesThisWeek}
              before={weekly.minutesLastWeek}
            />
            <WeekCompare
              label="Accuracy"
              now={Math.round(weekly.avgAccuracyThisWeek * 100)}
              before={Math.round(weekly.avgAccuracyLastWeek * 100)}
              suffix="%"
            />
          </View>

          {(weekly.topDomain || weekly.mostImprovedDomain) && (
            <View style={styles.weeklyTags}>
              {weekly.topDomain && (
                <Text style={styles.weeklyTag}>
                  Most practised: {DOMAIN_META[weekly.topDomain].icon} {DOMAIN_META[weekly.topDomain].label}
                </Text>
              )}
              {weekly.mostImprovedDomain && (
                <Text style={[styles.weeklyTag, styles.weeklyTagGood]}>
                  Most improved: {DOMAIN_META[weekly.mostImprovedDomain].label} +
                  {Math.round(weekly.mostImprovedDelta)} pts
                </Text>
              )}
            </View>
          )}
        </Card>
      )}

      {/* ── Times tables mastery ─────────────────────────────────────────────
          Analytics knew nothing about the 12 x 12 grid, which is the one
          number a player working through it actually cares about. */}
      {factSummary.total > 0 && (
        <Card variant="elevated" style={styles.domainCard}>
          <Text style={styles.sectionTitle}>✖️ Times Tables</Text>
          <Text style={styles.domainSubtitle}>
            {factSummary.mastered} of {factSummary.of} facts you can recall instantly
          </Text>
          <View style={styles.factBar}>
            {(['mastered', 'strong', 'learning', 'shaky'] as const).map((band) =>
              factSummary.counts[band] > 0 ? (
                <View
                  key={band}
                  style={{
                    flex: factSummary.counts[band],
                    backgroundColor: FACT_BAND_COLOR[band],
                  }}
                />
              ) : null,
            )}
            {factSummary.counts.unseen > 0 && (
              <View style={{ flex: factSummary.counts.unseen, backgroundColor: Colors.surfaceAlt }} />
            )}
          </View>
          <View style={styles.factLegend}>
            {(['mastered', 'strong', 'learning', 'shaky', 'unseen'] as const).map((band) => (
              <View key={band} style={styles.factLegendItem}>
                <View style={[styles.factSwatch, { backgroundColor: FACT_BAND_COLOR[band] }]} />
                <Text style={styles.factLegendText}>
                  {FACT_BAND_LABEL[band]} {factSummary.counts[band]}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      )}

      {/* ── Where you're being pitched ───────────────────────────────────────
          The staircase tunes difficulty every session and never said so.
          Fine while it's working, confusing when it isn't. */}
      {calibration.length > 0 && (
        <Card variant="elevated" style={styles.domainCard}>
          <Text style={styles.sectionTitle}>🎚 Where you're being pitched</Text>
          <Text style={styles.domainSubtitle}>
            Difficulty is tuned to keep you near 85% correct — the accuracy where learning is fastest
          </Text>
          <View style={styles.calibrationList}>
            {calibration.map((row) => (
              <View key={row.exerciseType} style={styles.calibrationRow}>
                <View style={styles.calibrationHeader}>
                  <Text style={styles.calibrationTitle}>
                    {row.icon} {row.title}
                  </Text>
                  <Text style={styles.calibrationLevel}>
                    Lv {row.level} · {row.levelLabel}
                  </Text>
                </View>
                <View style={styles.calibrationTrack}>
                  <View
                    style={[
                      styles.calibrationFill,
                      {
                        width: `${Math.round(row.intensity * 100)}%`,
                        backgroundColor: row.band === 'topping-out' ? Colors.success : Colors.primary,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.calibrationBand}>
                  {row.provisional
                    ? `Still calibrating — ${row.trials} answers in`
                    : describeBand(row.band)}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      )}

      {/* ── Cognitive domains ───────────────────────────────────────────────── */}
      {playedDomains.length > 0 && (
        <Card variant="elevated" style={styles.domainCard}>
          <Text style={styles.sectionTitle}>Cognitive Domains</Text>
          <Text style={styles.domainSubtitle}>Your score vs the community average</Text>
          <View style={styles.domainList}>
            {playedDomains.map((d) => {
              const stat = domains[d];
              const meta = DOMAIN_META[d];
              const acc = accByDomain[d];
              const tr = trendMap[d];
              const arrow = tr?.direction === 'up' ? '↑' : tr?.direction === 'down' ? '↓' : '';
              const trendSuffix = tr?.projected ? `  ·  ${arrow || '→'} ~${tr.projected}` : '';
              const benchmark = COMMUNITY_BENCHMARKS[d];
              const delta = stat.score - benchmark.avgScore;
              const above = delta >= 3;
              const below = delta <= -3;
              const pct = scoreToPercentile(stat.score, benchmark);
              const top = topPercent(pct);
              // Position of the community average marker as a % across the
              // domain's progress track. Used to render a small vertical
              // notch the player's score is compared against.
              const avgMarkerPct = `${benchmark.avgScore}%` as `${number}%`;
              // Star totals: sum stars across every level of this domain's
              // anchor exercise. Shows nothing when the player hasn't earned
              // any yet — no discouraging "0 stars" pill.
              const anchor = getEngineForDomain(d);
              const starTotal = anchor ? totalStarsForExercise(bestPerLevel, anchor.meta.type) : 0;
              return (
                <View key={d} style={styles.domainRow}>
                  <Text style={styles.domainRowIcon}>{meta.icon}</Text>
                  <View style={styles.domainRowInfo}>
                    <View style={styles.domainRowTop}>
                      <Text style={styles.domainRowLabel}>{meta.label}</Text>
                      <View style={styles.domainRowRight}>
                        {starTotal > 0 && (
                          <View style={styles.starTotalPill}>
                            <Text style={styles.starTotalText}>★ {starTotal}</Text>
                          </View>
                        )}
                        <Text style={[styles.domainRowScore, { color: meta.color }]}>
                          {stat.score}
                          <Text style={styles.domainRowScoreMax}>/100</Text>
                        </Text>
                      </View>
                    </View>
                    <View style={styles.domainRowTrack}>
                      <View style={[styles.domainRowFill, { width: `${stat.score}%`, backgroundColor: meta.color }]} />
                      {/* Community-average marker. Sits on top of the bar at
                          the position equal to avgScore. */}
                      <View
                        style={[styles.communityAvgMarker, { left: avgMarkerPct }]}
                      />
                    </View>
                    {/* Comparison line — explicit delta + percentile. */}
                    <View style={styles.comparisonRow}>
                      <Text style={styles.comparisonAvg}>Avg ~{benchmark.avgScore}</Text>
                      <Text
                        style={[
                          styles.comparisonDelta,
                          above && { color: Colors.success },
                          below && { color: Colors.warning },
                          !above && !below && { color: Colors.textMuted },
                        ]}
                      >
                        {delta > 0 ? '+' : ''}{delta} {above ? 'above' : below ? 'below' : 'around'} avg
                      </Text>
                      <Text style={styles.comparisonPercentile}>
                        Top {top}%
                      </Text>
                    </View>
                    <Text style={styles.domainRowMeta}>
                      {(stat.sessions === 0
                        ? 'Baseline score'
                        : `${stat.sessions} session${stat.sessions !== 1 ? 's' : ''}${acc !== undefined ? ` · ${Math.round(acc * 100)}% avg accuracy` : ''}`) + trendSuffix}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </Card>
      )}

      {/* ── Speed trend ("am I getting faster?") ────────────────────────────── */}
      {speedTrends.some((t) => t.enough) && (
        <Card variant="elevated" style={styles.domainCard}>
          <Text style={styles.sectionTitle}>⚡ Speed Trend</Text>
          <Text style={styles.domainSubtitle}>Your recent answer speed vs your first sessions</Text>
          <View style={styles.domainList}>
            {speedTrends.filter((t) => t.enough).map((t) => {
              const meta = DOMAIN_META[t.domain];
              const faster = t.pctFaster >= 3;
              const slower = t.pctFaster <= -3;
              const deltaColor = faster ? Colors.success : slower ? Colors.error : Colors.textMuted;
              const deltaLabel = faster
                ? `▼ ${Math.round(t.pctFaster)}% faster`
                : slower
                ? `▲ ${Math.round(-t.pctFaster)}% slower`
                : '≈ about the same';
              return (
                <View key={t.domain} style={styles.speedRow}>
                  <Text style={styles.domainRowIcon}>{meta.icon}</Text>
                  <Text style={styles.speedDomainLabel}>{meta.label}</Text>
                  <Text style={styles.speedTime}>{(t.recentMs / 1000).toFixed(1)}s</Text>
                  <Text style={[styles.speedDelta, { color: deltaColor }]}>{deltaLabel}</Text>
                </View>
              );
            })}
          </View>
        </Card>
      )}

      {/* ── XP per day — bar chart ──────────────────────────────────────────── */}
      <ChartCard
        title="XP Earned — Last 7 Days"
        subtitle="Points awarded per day including streak bonus"
        color={CHART_COLORS.score}
      >
        <VictoryChart
          width={cw}
          height={CHART_H}
          padding={CHART_PAD_BAR}
          domain={{ x: [0.5, 7.5], y: [0, xpMax * 1.3] }}
        >
          <VictoryAxis
            tickValues={[1, 2, 3, 4, 5, 6, 7]}
            tickFormat={(t: number) => dayStats[t - 1]?.label ?? ''}
            style={xAxisStyle}
          />
          <VictoryAxis
            dependentAxis
            tickFormat={(t: number) => (t === 0 ? '0' : `${t}`)}
            style={yAxisStyle}
            tickCount={5}
          />
          <VictoryBar
            data={dayStats.map((d, i) => ({ x: i + 1, y: d.xpEarned }))}
            style={{ data: { fill: CHART_COLORS.score } }}
            cornerRadius={{ top: 5 } as any}
            barWidth={barW}
          />
        </VictoryChart>
      </ChartCard>

      {/* ── Score per session — line + area ─────────────────────────────────── */}
      <ChartCard
        title="Score Trend"
        subtitle={hasLinear ? `Last ${scrPoints.length} sessions` : 'Play at least 2 sessions to see the trend'}
        color={CHART_COLORS.score}
        empty={!hasLinear}
        emptyText="Play 2+ sessions to unlock the score trend"
      >
        {hasLinear && (
          <TrendChart
              points={scrPoints}
              color={CHART_COLORS.score}
              width={cw}
              formatY={(t: number) => (t >= 1000 ? `${(t / 1000).toFixed(1)}k` : `${t}`)}
            />
        )}
      </ChartCard>

      {/* ── Wide Vision threshold ────────────────────────────────────────────
          The one measure in the app with durable transfer evidence behind it,
          and what improves is the threshold rather than the score. Lower is
          better here, which is the opposite of every other chart — hence the
          explicit label. */}
      {ufovPoints.length >= 2 && (
        <ChartCard
          title="Wide Vision Threshold"
          subtitle={`Last ${ufovPoints.length} sessions · lower is sharper`}
          color={CHART_COLORS.speed}
          badge="ms"
        >
          <TrendChart
            points={ufovPoints}
            color={CHART_COLORS.speed}
            width={cw}
            formatY={(t: number) => `${Math.round(t)}`}
          />
        </ChartCard>
      )}

      {/* ── Accuracy trend ─────────────────────────────────────────────────── */}
      <ChartCard
        title="Accuracy Trend"
        subtitle={hasLinear ? `Last ${accPoints.length} sessions` : 'Play at least 2 sessions to see the trend'}
        color={CHART_COLORS.accuracy}
        badge="% correct"
        badgeColor={CHART_COLORS.accuracy}
        empty={!hasLinear}
        emptyText="Play 2+ sessions to unlock accuracy tracking"
      >
        {hasLinear && (
          <TrendChart
              points={accPoints}
              color={CHART_COLORS.accuracy}
              width={cw}
              formatY={(t: number) => `${t}%`}
              yDomain={[0, 100]}
            />
        )}
      </ChartCard>

      {/* ── Response time ──────────────────────────────────────────────────── */}
      <ChartCard
        title="Response Time"
        subtitle={hasLinear ? `Last ${rspPoints.length} sessions` : 'Play at least 2 sessions to see the trend'}
        color={CHART_COLORS.speed}
        badge="Lower is better"
        badgeColor={CHART_COLORS.speed}
        empty={!hasLinear}
        emptyText="Play 2+ sessions to unlock response time tracking"
      >
        {hasLinear && (
          <TrendChart
              points={rspPoints}
              color={CHART_COLORS.speed}
              width={cw}
              formatY={(t: number) => `${t}s`}
              filled={false}
            />
        )}
      </ChartCard>

      {/* ── Category breakdown ─────────────────────────────────────────────── */}
      <ChartCard
        title="Exercises by Category"
        subtitle="All-time completions per category"
        color={CHART_COLORS.category}
        empty={catStats.length === 0}
        emptyText="Complete exercises to see your category breakdown"
      >
        {catStats.length > 0 && (
          <VictoryChart
            width={cw}
            height={Math.max(CHART_H, catStats.length * 52 + 60)}
            padding={{ top: 12, bottom: 44, left: 90, right: 16 }}
            domain={{ y: [0, catMax * 1.3] }}
            domainPadding={{ x: 24 }}
          >
            <VictoryAxis style={xAxisStyle} />
            <VictoryAxis
              dependentAxis
              tickFormat={(t: number) => (Number.isInteger(t) ? `${t}` : '')}
              style={yAxisStyle}
              tickCount={Math.min(catMax + 1, 6)}
            />
            <VictoryBar
              horizontal
              data={catStats.map((c) => ({ x: c.label, y: c.count }))}
              style={{ data: { fill: CHART_COLORS.category } }}
              cornerRadius={{ top: 5 } as any}
              barWidth={20}
            />
          </VictoryChart>
        )}
      </ChartCard>

      {/* ── All-time bests ─────────────────────────────────────────────────── */}
      {hasAny && (
        <Card variant="elevated" style={styles.bestsCard}>
          <Text style={styles.sectionTitle}>All-Time Bests</Text>
          <View style={styles.bestsGrid}>
            <BestStat icon="🎯" label="Best Accuracy" value={`${Math.round(bestAccuracy * 100)}%`} />
            <BestStat
              icon="⏱"
              label="Fastest Response"
              value={fastestAvgResponseTimeMs > 0 ? `${(fastestAvgResponseTimeMs / 1000).toFixed(1)}s` : '—'}
            />
            <BestStat
              icon="🔥"
              label="Best Streak"
              value={streak > 0 ? `${streak} days` : '—'}
            />
            <BestStat
              icon="⚡"
              label="Best Session Score"
              value={
                sessionHistory.length > 0
                  ? Math.max(...sessionHistory.map((r) => r.totalScore)).toLocaleString()
                  : '—'
              }
            />
          </View>
        </Card>
      )}

      {/* ── Empty state banner when brand new ─────────────────────────────── */}
      {!hasAny && (
        <View style={styles.emptyBanner}>
          <Text style={styles.emptyEmoji}>🧠</Text>
          <Text style={styles.emptyTitle}>No data yet</Text>
          <Text style={styles.emptyBody}>
            Complete your first workout on the Home tab and come back to track your performance.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SummaryCard({
  icon, label, value, color, textColor,
}: { icon: string; label: string; value: string; color: string; textColor: string }) {
  return (
    <View style={[styles.summaryCard, { backgroundColor: color }]}>
      <Text style={styles.summaryIcon}>{icon}</Text>
      <Text style={[styles.summaryValue, { color: textColor }]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function WeekStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.weekStat}>
      <Text style={styles.weekStatValue}>{value}</Text>
      <Text style={styles.weekStatLabel}>{label}</Text>
    </View>
  );
}

function WeekDivider() {
  return <View style={styles.weekDivider} />;
}

function ActivityDot({ day }: { day: DayStats }) {
  const active = day.sessions > 0;
  return (
    <View style={styles.activityDayWrap}>
      <View
        style={[
          styles.activityDot,
          active ? styles.activityDotActive : styles.activityDotInactive,
        ]}
      >
        {active && <Text style={styles.activityDotCount}>{day.sessions}</Text>}
      </View>
      <Text style={styles.activityDayLabel}>{day.label}</Text>
    </View>
  );
}

function ChartCard({
  title,
  subtitle,
  color,
  badge,
  badgeColor,
  empty = false,
  emptyText,
  children,
}: {
  title: string;
  subtitle?: string;
  color: string;
  badge?: string;
  badgeColor?: string;
  empty?: boolean;
  emptyText?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card variant="elevated" style={styles.chartCard} padding="none">
      {/* Colour accent strip */}
      <View style={[styles.chartAccent, { backgroundColor: color }]} />
      <View style={styles.chartInner}>
        <View style={styles.chartHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.chartTitle}>{title}</Text>
            {subtitle && <Text style={styles.chartSubtitle}>{subtitle}</Text>}
          </View>
          {badge && (
            <View style={[styles.chartBadge, { backgroundColor: `${badgeColor ?? color}18` }]}>
              <Text style={[styles.chartBadgeText, { color: badgeColor ?? color }]}>{badge}</Text>
            </View>
          )}
        </View>
        {empty ? (
          <View style={styles.chartEmpty}>
            <Text style={styles.chartEmptyText}>{emptyText}</Text>
          </View>
        ) : (
          children
        )}
      </View>
    </Card>
  );
}

function BestStat({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.bestStatItem}>
      <Text style={styles.bestStatIcon}>{icon}</Text>
      <Text style={styles.bestStatValue}>{value}</Text>
      <Text style={styles.bestStatLabel}>{label}</Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  weeklyHeadline: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    marginTop: Spacing.xs,
    lineHeight: 21,
  },
  weeklyRow: { flexDirection: 'row', marginTop: Spacing.md, gap: Spacing.sm },
  weeklyCell: { flex: 1, gap: 1 },
  weeklyValue: { fontSize: FontSize.xxl, fontWeight: FontWeight.bold, color: Colors.text },
  weeklyLabel: { fontSize: FontSize.sm, color: Colors.textSecondary },
  weeklyDelta: { fontSize: FontSize.xs },
  weeklyTags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.md },
  weeklyTag: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  weeklyTagGood: { backgroundColor: Colors.successLight, color: Colors.success },

  factBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: Spacing.sm,
    backgroundColor: Colors.surfaceAlt,
  },
  factLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.sm },
  factLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  factSwatch: { width: 10, height: 10, borderRadius: 3 },
  factLegendText: { fontSize: FontSize.xs, color: Colors.textSecondary },

  calibrationList: { gap: Spacing.md, marginTop: Spacing.sm },
  calibrationRow: { gap: 5 },
  calibrationHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  calibrationTitle: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  calibrationLevel: { fontSize: FontSize.xs, color: Colors.textMuted },
  calibrationTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surfaceAlt,
    overflow: 'hidden',
  },
  calibrationFill: { height: 8, borderRadius: 4 },
  calibrationBand: { fontSize: FontSize.xs, color: Colors.textSecondary },

  flex: { flex: 1, backgroundColor: Colors.background },
  container: { paddingHorizontal: Spacing.md },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  headerTitle: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text },
  headerSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  brainScorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  brainScorePillLabel: { fontSize: 16 },
  brainScorePillValue: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.primary },

  // Summary grid
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  summaryCard: {
    width: '47.5%',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  summaryIcon: { fontSize: 22 },
  summaryValue: { fontSize: FontSize.xl, fontWeight: FontWeight.extrabold, marginTop: 2 },
  summaryLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: FontWeight.medium },

  // This week card
  weekCard: { marginBottom: Spacing.md },
  weekHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  weekTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.semibold, color: Colors.text },
  weekRange: { fontSize: FontSize.sm, color: Colors.textSecondary },
  weekStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  weekStat: { flex: 1, alignItems: 'center' },
  weekStatValue: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.text },
  weekStatLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2, textAlign: 'center' },
  weekDivider: { width: 1, height: 32, backgroundColor: Colors.border },

  // Activity strip
  activityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  activityDayWrap: { alignItems: 'center', gap: 4 },
  activityDot: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityDotActive: { backgroundColor: Colors.primary },
  activityDotInactive: { backgroundColor: Colors.surfaceAlt },
  activityDotCount: { fontSize: 11, fontWeight: FontWeight.bold, color: Colors.white },
  activityDayLabel: { fontSize: 10, color: Colors.textSecondary, fontWeight: FontWeight.medium },

  // Cognitive domains
  domainCard: { marginBottom: Spacing.md },
  domainSubtitle: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  domainList: { gap: Spacing.md, marginTop: Spacing.md },
  domainRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  domainRowIcon: { fontSize: 22 },
  speedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  speedDomainLabel: { flex: 1, fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  speedTime: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.textSecondary, minWidth: 44, textAlign: 'right' },
  speedDelta: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, minWidth: 96, textAlign: 'right' },
  domainRowInfo: { flex: 1 },
  domainRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  domainRowLabel: { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.text },
  domainRowRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  starTotalPill: {
    backgroundColor: '#FFF4E0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#F5A62340',
  },
  starTotalText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: '#B8860B',
  },
  domainRowScore: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold },
  domainRowScoreMax: { fontSize: FontSize.xs, fontWeight: FontWeight.medium, color: Colors.textMuted },
  domainRowTrack: { height: 6, backgroundColor: Colors.surfaceAlt, borderRadius: 3, overflow: 'visible' },
  domainRowFill: { height: 6, borderRadius: 3 },
  // Vertical notch sitting above the bar at the community-average position.
  // We deliberately use `overflow: 'visible'` on the track so this can poke
  // a little above the fill line — it reads more like a marker than part of
  // the bar itself.
  communityAvgMarker: {
    position: 'absolute',
    top: -3,
    width: 2,
    height: 12,
    marginLeft: -1,
    backgroundColor: Colors.textSecondary,
    borderRadius: 1,
    opacity: 0.7,
  },
  comparisonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    gap: 6,
  },
  comparisonAvg: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    fontWeight: FontWeight.medium,
  },
  comparisonDelta: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    flex: 1,
    textAlign: 'center',
  },
  comparisonPercentile: {
    fontSize: FontSize.xs,
    color: Colors.primary,
    fontWeight: FontWeight.bold,
  },
  domainRowMeta: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 5 },

  // Chart cards
  chartCard: { marginBottom: Spacing.md, overflow: 'hidden' },
  chartAccent: { height: 3, width: '100%' },
  chartInner: { padding: Spacing.md },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  chartTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.semibold, color: Colors.text },
  chartSubtitle: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  chartBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
  },
  chartBadgeText: { fontSize: FontSize.xs, fontWeight: FontWeight.bold },
  chartEmpty: {
    height: 100,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  chartEmptyText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },

  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },

  // All-time bests
  bestsCard: { marginBottom: Spacing.md },
  bestsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  bestStatItem: {
    width: '47.5%',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  bestStatIcon: { fontSize: 22 },
  bestStatValue: { fontSize: FontSize.lg, fontWeight: FontWeight.extrabold, color: Colors.text },
  bestStatLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'center' },

  // Empty banner
  emptyBanner: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyEmoji: { fontSize: 56 },
  emptyTitle: { fontSize: FontSize.xl, fontWeight: FontWeight.extrabold, color: Colors.text },
  emptyBody: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});
