import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearRecentItems, hydrate, snapshot, subscribe } from '../utils/engines/recentItems';

/**
 * Persists the engines' "recently shown" history so bank-backed exercises
 * (spelling, vocabulary, analogies, sentence-fix) don't replay the same items
 * every day. The history itself lives in a React-Native-free module so the
 * engines stay unit-testable; this file is the only part that touches storage.
 */

const KEY = 'brain-cortex:recent-items:v1';
const WRITE_DELAY_MS = 1_500;

let writeTimer: ReturnType<typeof setTimeout> | null = null;
let loading: Promise<void> | null = null;

/**
 * Load the saved history and start persisting changes. Safe to call more than
 * once: it loads a single time, and every caller waits on that same load.
 * Failures are non-fatal: the app just falls back to an in-memory history for
 * the session.
 */
export function initRecentItems(): Promise<void> {
  loading ??= load();
  return loading;
}

async function load(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    hydrate(raw ? JSON.parse(raw) : null);
  } catch {
    hydrate(null);
  }

  subscribe(() => {
    if (writeTimer) clearTimeout(writeTimer);
    writeTimer = setTimeout(() => {
      writeTimer = null;
      save();
    }, WRITE_DELAY_MS);
  });
}

function save(): void {
  AsyncStorage.setItem(KEY, JSON.stringify(snapshot())).catch(() => {
    // Best-effort: a failed write only costs freshness, never correctness.
  });
}

/**
 * Forget the history and the review schedule, saved copy included, for when the
 * player changes. Written at once rather than after the usual delay: the app
 * may well be closed straight after signing out.
 */
export function forgetRecentItems(): void {
  clearRecentItems();
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  save();
}
