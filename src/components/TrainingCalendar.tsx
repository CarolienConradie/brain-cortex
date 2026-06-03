import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { SessionRecord } from '../store/progressStore';
import { Colors, FontSize, FontWeight, Radius } from '../constants/theme';

const WEEKS = 5;
const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function levelColor(count: number): string {
  if (count <= 0) return Colors.surfaceAlt;
  if (count === 1) return `${Colors.primary}40`;
  if (count === 2) return `${Colors.primary}99`;
  return Colors.primary;
}

/** A weekday-aligned heatmap of the last 5 weeks of training activity. */
export default function TrainingCalendar({ history }: { history: SessionRecord[] }) {
  const { cells, activeDays } = useMemo(() => {
    const counts = new Map<string, number>();
    history.forEach((r) => counts.set(r.date, (counts.get(r.date) ?? 0) + 1));

    const today = new Date();
    const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayKey = dateKey(todayMid);
    // Start at the Sunday (WEEKS-1) weeks before this week.
    const start = new Date(todayMid);
    start.setDate(start.getDate() - todayMid.getDay() - (WEEKS - 1) * 7);

    const out: { key: string; count: number; isToday: boolean; isFuture: boolean }[] = [];
    let active = 0;
    for (let i = 0; i < WEEKS * 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = dateKey(d);
      const count = counts.get(key) ?? 0;
      if (count > 0) active += 1;
      out.push({ key, count, isToday: key === todayKey, isFuture: d.getTime() > todayMid.getTime() });
    }
    return { cells: out, activeDays: active };
  }, [history]);

  const rows = Array.from({ length: WEEKS }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  return (
    <View>
      <View style={styles.headerRow}>
        {DAY_LABELS.map((l, i) => (
          <Text key={i} style={styles.dayLabel}>{l}</Text>
        ))}
      </View>
      {rows.map((row, w) => (
        <View key={w} style={styles.weekRow}>
          {row.map((cell) => (
            <View
              key={cell.key}
              style={[
                styles.cell,
                { backgroundColor: levelColor(cell.count) },
                cell.isFuture && styles.future,
                cell.isToday && styles.today,
              ]}
            />
          ))}
        </View>
      ))}
      <View style={styles.legendRow}>
        <Text style={styles.legendText}>{activeDays} active {activeDays === 1 ? 'day' : 'days'} · last 5 weeks</Text>
        <View style={styles.legendScale}>
          <Text style={styles.legendText}>Less</Text>
          {[0, 1, 2, 3].map((c) => (
            <View key={c} style={[styles.legendCell, { backgroundColor: levelColor(c) }]} />
          ))}
          <Text style={styles.legendText}>More</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', gap: 5, marginBottom: 5 },
  weekRow: { flexDirection: 'row', gap: 5, marginBottom: 5 },
  dayLabel: { flex: 1, textAlign: 'center', fontSize: 10, color: Colors.textMuted, fontWeight: FontWeight.medium },
  cell: { flex: 1, aspectRatio: 1, borderRadius: Radius.sm },
  future: { opacity: 0.35 },
  today: { borderWidth: 2, borderColor: Colors.primary },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    flexWrap: 'wrap',
    gap: 6,
  },
  legendScale: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendText: { fontSize: FontSize.xs, color: Colors.textMuted },
  legendCell: { width: 12, height: 12, borderRadius: 3 },
});
