import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextStyle } from 'react-native';
import { Colors, FontSize, FontWeight, Spacing } from '../../../constants/theme';

interface Props {
  getElapsed: () => number;
  running: boolean;
  resetKey: number;
  style?: TextStyle;
  /** Defaults to seconds with tenths ("4.2s") — right for a single question. */
  format?: (ms: number) => string;
}

const secondsWithTenths = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

// A subtle count-up stopwatch shown during a question. No limit, no failure state —
// it just reflects how long the player is taking. Self-updating on its own interval
// so the parent screen does not re-render every tick.
function StopwatchImpl({ getElapsed, running, resetKey, style, format = secondsWithTenths }: Props) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!running) return;
    setMs(0);
    const id = setInterval(() => setMs(getElapsed()), 100);
    return () => clearInterval(id);
  }, [running, resetKey, getElapsed]);
  return <Text style={[styles.stopwatch, style]}>⏱ {format(ms)}</Text>;
}

export const Stopwatch = React.memo(StopwatchImpl);

const styles = StyleSheet.create({
  stopwatch: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textMuted,
    marginBottom: Spacing.xs,
  },
});
