import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { refreshCloudSync, startCloudSync } from '../services/cloudSync';
import { useAuthStore } from '../store/authStore';
import { clearPlayerData } from '../store/playerData';

/**
 * Runs cloud sync for whoever is signed in, and clears their data from this
 * device when they sign out. How syncing works is in services/cloudSync; this
 * only ties it to the auth state.
 */
export function useCloudSync() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const isDemo = useAuthStore((s) => s.isDemo);
  const setCloudSyncResolved = useAuthStore((s) => s.setCloudSyncResolved);
  const setCloudSyncError = useAuthStore((s) => s.setCloudSyncError);
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = userId;

    // Demo sessions are entirely local, never touch Firestore, never wipe
    // the seeded progress (the demo's data IS what we want to show).
    if (isDemo) {
      setCloudSyncResolved(true);
      return;
    }

    if (!userId) {
      // Guarded by `prevUserId` so app launch, which is signed out until
      // Firebase answers, never wipes anything.
      if (prevUserId) {
        clearPlayerData();
        setCloudSyncError(null);
      }
      return;
    }

    setCloudSyncResolved(false);
    const stop = startCloudSync({
      playerId: userId,
      onSettled: () => setCloudSyncResolved(true),
      onResult: (error) => {
        setCloudSyncError(error);
        if (__DEV__) {
          if (error) console.warn('[cloudSync] FAILED:', error);
          else console.log('[cloudSync] in step with the cloud');
        }
      },
    });
    const returning = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshCloudSync();
    });
    return () => {
      returning.remove();
      stop();
    };
  }, [userId, isDemo, setCloudSyncResolved, setCloudSyncError]);
}
