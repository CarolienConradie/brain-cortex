import AsyncStorage from '@react-native-async-storage/async-storage';
import { hydrate, snapshot, subscribe } from '../utils/engines/recentItems';

/**
 * Persists the engines' "recently shown" history so bank-backed exercises
 * (spelling, vocabulary, analogies, sentence-fix) don't replay the same items
 * every day. The history itself lives in a React-Native-free module so the
 * engines stay unit-testable; this file is the only part that touches storage.
 */

const KEY = 'brain-cortex:recent-items:v1';
const WRITE_DELAY_MS = 1_500;

let writeTimer: ReturnType<typeof setTimeout> | null = null;
let unsubscribe: (() => void) | null = null;

/**
 * Load the saved history and start persisting changes. Safe to call more than
 * once — later calls replace the previous subscription. Failures are
 * non-fatal: the app just falls back to an in-memory history for the session.
 */
export async function initRecentItems(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    hydrate(raw ? JSON.parse(raw) : null);
  } catch {
    hydrate(null);
  }

  unsubscribe?.();
  unsubscribe = subscribe(() => {
    if (writeTimer) clearTimeout(writeTimer);
    writeTimer = setTimeout(() => {
      writeTimer = null;
      AsyncStorage.setItem(KEY, JSON.stringify(snapshot())).catch(() => {
        // Best-effort: a failed write only costs freshness, never correctness.
      });
    }, WRITE_DELAY_MS);
  });
}
