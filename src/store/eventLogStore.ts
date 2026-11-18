import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ExerciseSource, SessionResult } from '../types';
import {
  buildSessionLog,
  manualToSessionLog,
  ManualSessionInput,
  SessionLog,
} from '../utils/sessionLog';
import { useAuthStore } from './authStore';
import { useProgressStore } from './progressStore';
import { logSessionToCloud } from '../services/sync';

// Re-export the dataset schema + builders so existing imports keep working.
export type { QuestionLog, SessionLog, ManualSessionInput } from '../utils/sessionLog';
export { buildSessionLog, manualToSessionLog } from '../utils/sessionLog';

const CAP = 5000; // plenty for a personal study; export regularly to keep everything

/**
 * Best-effort upload of a finished session to the cloud event log — only for a
 * signed-in (non-demo) user who has opted in to research. Fire-and-forget: offline writes
 * are queued by Firestore, and the local log is always the on-device source of
 * truth, so a failure here is harmless.
 */
function maybeUploadSession(log: SessionLog) {
  const { user, isDemo } = useAuthStore.getState();
  const uid = user?.id;
  const consent = useProgressStore.getState().researchConsent;
  // A demo session has no Firebase account behind it. Ticking the research
  // box in a demo used to send its sessions to Firestore under 'demo-local'.
  if (uid && consent && !isDemo) {
    logSessionToCloud(uid, log).catch(() => {});
  }
}

interface EventLogState {
  sessions: SessionLog[];
  logSession: (
    result: SessionResult,
    source: ExerciseSource,
    startedAtMs: number,
    /** Staircase position at session end, for level-driven sessions. */
    calibration?: number,
  ) => void;
  logManualSession: (input: ManualSessionInput) => void;
  clear: () => void;
  reset: () => void;
}

export const useEventLogStore = create<EventLogState>()(
  persist(
    (set) => ({
      sessions: [],
      logSession: (result, source, startedAtMs, calibration) => {
        const log = buildSessionLog(result, source, startedAtMs, calibration);
        set((state) => ({ sessions: [...state.sessions, log].slice(-CAP) }));
        maybeUploadSession(log);
      },
      logManualSession: (input) => {
        const log = manualToSessionLog(input);
        set((state) => ({ sessions: [...state.sessions, log].slice(-CAP) }));
        maybeUploadSession(log);
      },
      clear: () => set({ sessions: [] }),
      reset: () => set({ sessions: [] }),
    }),
    {
      name: 'event-log-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
