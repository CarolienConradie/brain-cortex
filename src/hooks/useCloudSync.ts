import { useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { useProgressStore, getProgressSnapshot } from '../store/progressStore';
import { useWorkoutStore } from '../store/workoutStore';
import { useEventLogStore } from '../store/eventLogStore';
import { useFactMasteryStore } from '../store/factMasteryStore';
import { useCalibrationStore } from '../store/calibrationStore';
import { useMistakeStore } from '../store/mistakeStore';
import { pullProgress, pushProgress, CloudSnapshot } from '../services/sync';

const PUSH_DEBOUNCE_MS = 2000;

/** Pull a readable message (incl. Firestore error code) from an unknown error. */
function errMessage(e: unknown): string {
  if (e && typeof e === 'object') {
    const code = (e as { code?: string }).code;
    const message = (e as { message?: string }).message;
    if (code && message) return `${code} — ${message}`;
    if (code) return code;
    if (message) return message;
  }
  return String(e);
}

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
 * Cloud failures never affect the local-first app, but they ARE surfaced:
 * logged to the console in dev and stored on `authStore.cloudSyncError`.
 */
/**
 * The document we actually store: progress, plus the sibling stores whose data
 * a player would hate to lose on a reinstall.
 */
function buildCloudSnapshot(): CloudSnapshot {
  return {
    ...getProgressSnapshot(useProgressStore.getState()),
    factMastery: useFactMasteryStore.getState().stats,
    calibration: useCalibrationStore.getState().byLevel,
    mistakes: useMistakeStore.getState().mistakes,
  };
}

export function useCloudSync() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const isDemo = useAuthStore((s) => s.isDemo);
  const setCloudSyncResolved = useAuthStore((s) => s.setCloudSyncResolved);
  const setCloudSyncError = useAuthStore((s) => s.setCloudSyncError);
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = userId;

    // Demo sessions are entirely local — never touch Firestore, never wipe
    // the seeded progress (the demo's data IS what we want to show).
    if (isDemo) {
      setCloudSyncResolved(true);
      return;
    }

    if (!userId) {
      // Signed out: wipe local user-scoped data so the next account starts
      // clean (prevents one user's progress leaking into another's on a shared
      // device). Guarded by `prevUserId` so app-launch (null → user) never wipes.
      if (prevUserId) {
        useProgressStore.getState().reset();
        useWorkoutStore.getState().reset();
        useEventLogStore.getState().reset();
        // These are user-scoped too. Leaving them would show the next account
        // on this device someone else's times-table grid.
        useFactMasteryStore.getState().clearAll();
        useCalibrationStore.getState().clearAll();
        useMistakeStore.getState().clearAll();
        setCloudSyncError(null);
      }
      return;
    }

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

        const local = buildCloudSnapshot();
        if (cloud && (cloud.updatedAt ?? 0) > (local.updatedAt ?? 0)) {
          // Cloud is ahead (reinstall or another device) → adopt it.
          useProgressStore.getState().hydrateFromCloud(cloud);
          // Fact mastery and calibration merge rather than overwrite, so a
          // session done on another device isn't discarded.
          if (cloud.factMastery) {
            useFactMasteryStore.getState().hydrateFromCloud(cloud.factMastery);
          }
          if (cloud.calibration) {
            useCalibrationStore.getState().hydrateFromCloud(cloud.calibration);
          }
          if (cloud.mistakes) {
            useMistakeStore.getState().hydrateFromCloud(cloud.mistakes);
          }
          lastPushedJson = JSON.stringify(buildCloudSnapshot());
          if (__DEV__) console.log('[cloudSync] hydrated from cloud');
        } else {
          // Local is ahead or cloud is empty → seed/refresh the cloud.
          lastPushedJson = JSON.stringify(local);
          await pushProgress(userId, local);
          if (__DEV__) console.log('[cloudSync] seeded cloud for', userId);
        }
        if (!cancelled) setCloudSyncError(null);
      } catch (e) {
        if (!cancelled) setCloudSyncError(errMessage(e));
        if (__DEV__) console.warn('[cloudSync] initial sync FAILED:', errMessage(e));
      } finally {
        if (!cancelled) {
          clearTimeout(safety);
          setCloudSyncResolved(true);
        }
      }
    };

    initialSync();

    // Push (debounced) on a change to any store the document carries.
    const schedulePush = () => {
      if (cancelled) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const snapshot = buildCloudSnapshot();
        const json = JSON.stringify(snapshot);
        if (json === lastPushedJson) return; // nothing meaningful changed
        lastPushedJson = json;
        pushProgress(userId, snapshot)
          .then(() => {
            if (!cancelled) setCloudSyncError(null);
            if (__DEV__) console.log('[cloudSync] pushed update');
          })
          .catch((e) => {
            if (!cancelled) setCloudSyncError(errMessage(e));
            if (__DEV__) console.warn('[cloudSync] push FAILED:', errMessage(e));
          });
      }, PUSH_DEBOUNCE_MS);
    };

    const unsubscribers = [
      useProgressStore.subscribe(schedulePush),
      useFactMasteryStore.subscribe(schedulePush),
      useCalibrationStore.subscribe(schedulePush),
      useMistakeStore.subscribe(schedulePush),
    ];

    return () => {
      cancelled = true;
      clearTimeout(safety);
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribers.forEach((off) => off());
    };
  }, [userId, isDemo]);
}
