import {
  claimPlayerData,
  CloudSnapshot,
  mergePlayerData,
  onPlayerDataChange,
  readPlayerData,
  whenPlayerDataLoaded,
} from '../store/playerData';
import { pullProgress, pushProgress } from './sync';

/**
 * Keeps one signed-in player's data and its cloud copy in step.
 *
 * The order is the whole point: load what this device saved, settle whose it
 * is, pull the cloud copy, merge, and only then push. Pushing any earlier
 * replaces a document nobody has looked at yet, which is how a phone left in a
 * drawer for a week could overwrite a week of progress made on another one.
 *
 * Each push is the complete state, so a failed one is made good by the next.
 * Failures never affect the local-first app: they are reported and retried.
 */

/** Where the cloud copy lives. Firestore in the app, a plain object in tests. */
export interface CloudCopy {
  pull: (playerId: string) => Promise<CloudSnapshot | null>;
  push: (playerId: string, snapshot: CloudSnapshot) => Promise<void>;
}

const FIRESTORE: CloudCopy = { pull: pullProgress, push: pushProgress };

const DEBOUNCE_MS = 2000;
/** The UI waits this long at most for the first sync, then goes on without it. */
const SETTLE_TIMEOUT_MS = 4000;
const RETRY_MS = 5000;
const MAX_RETRY_MS = 5 * 60_000;
/** How long sign-out waits for the last changes to upload. */
const FLUSH_TIMEOUT_MS = 3000;

export interface CloudSyncOptions {
  playerId: string;
  /** Called once: the first sync finished, failed, or took too long. */
  onSettled: () => void;
  /** Called after each attempt with what went wrong, or null when it worked. */
  onResult: (error: string | null) => void;
  cloud?: CloudCopy;
}

let flushActive: (() => Promise<void>) | null = null;

/** Start syncing. Returns a function that stops it for good. */
export function startCloudSync(options: CloudSyncOptions): () => void {
  const { playerId, onSettled, onResult, cloud = FIRESTORE } = options;

  let stopped = false;
  let claimed = false;
  /** `updatedAt` of the cloud copy as we last saw it; null until the first pull. */
  let cloudUpdatedAt: number | null = null;
  let pushedJson = '';
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  let runAgain = false;

  const schedule = (delayMs: number) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void sync(), delayMs);
  };

  async function syncOnce(): Promise<void> {
    if (!claimed) {
      await whenPlayerDataLoaded();
      if (stopped) return;
      await claimPlayerData(playerId);
      claimed = true;
      if (stopped) return;
    }

    // Holding something older than the copy we last saw means it was swapped
    // out underneath us (saved data that loaded late, say), so look again
    // rather than push it.
    if (cloudUpdatedAt === null || readPlayerData().updatedAt < cloudUpdatedAt) {
      const copy = await cloud.pull(playerId);
      if (stopped) return;
      if (copy) mergePlayerData(copy);
      cloudUpdatedAt = copy?.updatedAt ?? 0;
    }

    const snapshot = readPlayerData();
    const json = JSON.stringify(snapshot);
    if (json === pushedJson) return;
    await cloud.push(playerId, snapshot);
    // Only now: noting it before the push landed meant a failed push was
    // taken for a finished one, and never sent again.
    pushedJson = json;
    cloudUpdatedAt = snapshot.updatedAt;
  }

  /** One at a time. A call that lands mid-sync gets another pass after it. */
  function sync(): Promise<void> {
    if (running) {
      runAgain = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          runAgain = false;
          await syncOnce();
        } while (runAgain && !stopped);
        failures = 0;
        if (!stopped) onResult(null);
      } catch (e) {
        if (stopped) return;
        onResult(describeError(e));
        schedule(Math.min(MAX_RETRY_MS, RETRY_MS * 2 ** failures));
        failures += 1;
      } finally {
        running = null;
      }
    })();
    return running;
  }

  let settled = false;
  const settle = () => {
    if (settled || stopped) return;
    settled = true;
    clearTimeout(settleTimer);
    onSettled();
  };
  const settleTimer = setTimeout(settle, SETTLE_TIMEOUT_MS);

  const unsubscribe = onPlayerDataChange(() => schedule(DEBOUNCE_MS));
  void sync().then(settle);

  const flush = () => {
    if (timer) clearTimeout(timer);
    return sync();
  };
  flushActive = flush;

  return () => {
    stopped = true;
    unsubscribe();
    clearTimeout(settleTimer);
    if (timer) clearTimeout(timer);
    if (flushActive === flush) flushActive = null;
  };
}

/**
 * Upload anything still waiting. Signing out clears this device, so without
 * this a session finished seconds earlier would be gone for good.
 */
export async function flushCloudSync(): Promise<void> {
  if (!flushActive) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    flushActive(),
    new Promise((resolve) => {
      timer = setTimeout(resolve, FLUSH_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
}

/** A readable message (with the Firestore error code) from an unknown error. */
function describeError(e: unknown): string {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  if (code && message) return `${code}: ${message}`;
  return code ?? message ?? String(e);
}
