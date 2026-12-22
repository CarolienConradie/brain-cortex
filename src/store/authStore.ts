import { create } from 'zustand';
import { User as FirebaseUser } from '@firebase/auth';
import {
  signInWithEmail,
  signOutUser,
  signInWithGoogleCredential,
  subscribeToAuthState,
  getFriendlyAuthError,
} from '../services/auth';
import { User } from '../types';
import { identify, resetAnalytics } from '../services/analytics';
import { DEMO_PLAYER_ID, IS_DEMO_BUILD } from '../config/appMode';

interface AuthState {
  /** Raw Firebase user, source of truth for auth status */
  firebaseUser: FirebaseUser | null;
  /** App-level profile derived from Firebase user + game defaults */
  user: User | null;
  isAuthenticated: boolean;
  /** True once the initial Firebase auth state check has resolved */
  isAuthLoaded: boolean;
  /**
   * True when the user signed in via the local demo path (no Firebase
   * account). The app behaves identically except that useCloudSync no-ops
   * so demo progress is never pushed to a non-existent backend user.
   */
  isDemo: boolean;
  /** True during login / logout async operations */
  isLoading: boolean;
  /** Last auth error message, cleared on next operation */
  authError: string | null;
  /** True once the initial cloud sync (pull/seed) has settled for this session */
  cloudSyncResolved: boolean;
  setCloudSyncResolved: (resolved: boolean) => void;
  /** Last cloud-sync error message (null when syncing OK). Surfaced in dev. */
  cloudSyncError: string | null;
  setCloudSyncError: (error: string | null) => void;

  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  /** Local-only demo sign-in. Seeds an interesting progress state and routes
   *  past Baseline. Use logout() to exit. */
  loginAsDemo: () => void;
  /** Signs out. In the public demo build there is nothing to sign out of, so
   *  this resets the seeded profile instead. */
  logout: () => Promise<void>;
  clearError: () => void;
  /** Call once on app mount, wires onAuthStateChanged and returns unsubscribe.
   *  In the demo build it seeds the demo profile instead and never touches
   *  Firebase. */
  initAuthListener: () => () => void;
}

function buildUserProfile(firebaseUser: FirebaseUser): User {
  return {
    id: firebaseUser.uid,
    name: firebaseUser.displayName ?? firebaseUser.email?.split('@')[0] ?? 'Trainer',
    email: firebaseUser.email ?? '',
    xp: 0,
    level: 1,
    streak: 0,
    brainScore: 50,
    joinedAt: firebaseUser.metadata.creationTime ?? new Date().toISOString(),
  };
}

const DEMO_USER: User = {
  id: DEMO_PLAYER_ID,
  name: 'Demo Trainer',
  email: 'demo@braincortex.local',
  xp: 0,
  level: 1,
  streak: 0,
  brainScore: 50,
  joinedAt: new Date().toISOString(),
};

/** Auth state for a local demo session: signed in, no Firebase user, no sync. */
const DEMO_SESSION = {
  firebaseUser: null,
  user: DEMO_USER,
  isAuthenticated: true,
  isAuthLoaded: true,
  isDemo: true,
  authError: null,
  // Cloud sync is gated on isDemo so it never tries to push.
  cloudSyncResolved: true,
  cloudSyncError: null,
} satisfies Partial<AuthState>;

// Lazy, to avoid an import cycle: both reach eventLogStore, which reads this.
function demoData() {
  return require('../utils/demoData') as typeof import('../utils/demoData');
}
function cloudSync() {
  return require('../services/cloudSync') as typeof import('../services/cloudSync');
}

export const useAuthStore = create<AuthState>((set, get) => ({
  firebaseUser: null,
  user: null,
  isAuthenticated: false,
  isAuthLoaded: false,
  isDemo: false,
  isLoading: false,
  authError: null,
  cloudSyncResolved: false,
  cloudSyncError: null,

  setCloudSyncResolved: (resolved) => set({ cloudSyncResolved: resolved }),
  setCloudSyncError: (error) => set({ cloudSyncError: error }),

  initAuthListener: () => {
    if (IS_DEMO_BUILD) {
      // The public demo: no Firebase, no sign-in screen. Seed once the
      // persisted stores have loaded, then open straight onto the profile.
      let cancelled = false;
      void demoData()
        .startDemoProfile()
        .catch((e) => {
          if (__DEV__) console.warn('[demo] seeding failed:', e);
        })
        .then(() => {
          if (!cancelled) set(DEMO_SESSION);
        });
      return () => {
        cancelled = true;
      };
    }

    const unsubscribe = subscribeToAuthState((firebaseUser) => {
      // Don't let a Firebase auth callback (typically null on launch) clobber
      // an active demo session.
      if (get().isDemo) {
        set({ isAuthLoaded: true });
        return;
      }
      set({
        firebaseUser,
        user: firebaseUser ? buildUserProfile(firebaseUser) : null,
        isAuthenticated: !!firebaseUser,
        isAuthLoaded: true,
        // Each auth change re-gates on a fresh cloud sync.
        cloudSyncResolved: false,
      });
      // Bind the analytics user to the Firebase UID for cross-session
      // funnel tracking; drop the identity on sign-out so a shared device
      // doesn't attribute the next user's events to the previous one.
      if (firebaseUser) {
        identify(firebaseUser.uid, { email: firebaseUser.email ?? undefined });
      } else {
        resetAnalytics();
      }
    });
    return unsubscribe;
  },

  login: async (email, password) => {
    set({ isLoading: true, authError: null });
    try {
      await signInWithEmail(email, password);
    } catch (error) {
      set({ authError: getFriendlyAuthError(error) });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },

  loginWithGoogle: async (idToken) => {
    set({ isLoading: true, authError: null });
    try {
      await signInWithGoogleCredential(idToken);
    } catch (error) {
      set({ authError: getFriendlyAuthError(error) });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },

  loginAsDemo: () => {
    // Seed an interesting progress state and flip auth on. RootNavigator
    // re-renders to MainNavigator on the next tick.
    demoData().applyDemoSnapshot();
    set(DEMO_SESSION);
  },

  logout: async () => {
    set({ isLoading: true, authError: null });
    try {
      if (IS_DEMO_BUILD) {
        // No sign-in screen to return to: start the demo over instead.
        await demoData().startDemoProfile();
        set(DEMO_SESSION);
      } else if (get().isDemo) {
        // Pure-local sign-out: never call Firebase. The seeded data is cleared
        // by useCloudSync, the same as for any other player leaving.
        set({
          firebaseUser: null,
          user: null,
          isAuthenticated: false,
          isDemo: false,
          cloudSyncResolved: false,
          cloudSyncError: null,
        });
      } else {
        await cloudSync().flushCloudSync();
        await signOutUser();
      }
    } finally {
      set({ isLoading: false });
    }
  },

  clearError: () => set({ authError: null }),
}));
