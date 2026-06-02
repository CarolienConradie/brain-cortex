import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { useProgressStore, getProgressSnapshot } from '../store/progressStore';
import { pullProgress, pushProgress } from '../services/sync';

const PUSH_DEBOUNCE_MS = 2000;

/**
 * Keeps local progress and Firestore in sync while a user is signed in.
 *
 * - On sign-in: pulls the cloud snapshot. If it's newer than local (by
 *   updatedAt), it hydrates local from cloud (covers reinstall / new device).
 *   Otherwise it seeds the cloud with local data.
 * - While signed in: pushes a full snapshot (debounced) whenever progress
 *   changes. Each write is the complete state, so it's idempotent and
 *   self-healing — a failed/offline write is corrected by the next one.
 *
 * Everything is wrapped so cloud failures never affect the local-first app.
 */
export function useCloudSync() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const setCloudSyncResolved = useAuthStore((s) => s.setCloudSyncResolved);

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let lastPushedJson = '';

    setCloudSyncResolved(false);
    // Safety net: never block the UI on a hung/offline Firestore request.
    const safety = setTimeout(() => {
      if (!cancelled) setCloudSyncResolved(true);
    }, 4000);

    const initialSync = async () => {
      try {
        const cloud = await pullProgress(userId);
        if (cancelled) return;

        const local = getProgressSnapshot(useProgressStore.getState());
        if (cloud && (cloud.updatedAt ?? 0) > (local.updatedAt ?? 0)) {
          // Cloud is ahead (reinstall or another device) → adopt it.
          useProgressStore.getState().hydrateFromCloud(cloud);
          lastPushedJson = JSON.stringify(getProgressSnapshot(useProgressStore.getState()));
        } else {
          // Local is ahead or cloud is empty → seed/refresh the cloud.
          lastPushedJson = JSON.stringify(local);
          await pushProgress(userId, local);
        }
      } catch {
        // Local-first: ignore sync failures (offline, rules, Firestore not enabled).
      } finally {
        if (!cancelled) {
          clearTimeout(safety);
          setCloudSyncResolved(true);
        }
      }
    };

    initialSync();

    // Push (debounced) on any progress change.
    const unsubscribe = useProgressStore.subscribe(() => {
      if (cancelled) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const snapshot = getProgressSnapshot(useProgressStore.getState());
        const json = JSON.stringify(snapshot);
        if (json === lastPushedJson) return; // nothing meaningful changed
        lastPushedJson = json;
        pushProgress(userId, snapshot).catch(() => {});
      }, PUSH_DEBOUNCE_MS);
    });

    return () => {
      cancelled = true;
      clearTimeout(safety);
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [userId]);
}
