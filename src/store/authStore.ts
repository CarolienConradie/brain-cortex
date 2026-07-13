import { create } from 'zustand';
import { User as FirebaseUser } from '@firebase/auth';
import {
  signInWithEmail,
  signUpWithEmail,
  signOutUser,
  signInWithGoogleCredential,
  subscribeToAuthState,
  getFriendlyAuthError,
} from '../services/auth';
import { User } from '../types';
import { identify, resetAnalytics } from '../services/analytics';

interface AuthState {
  /** Raw Firebase user — source of truth for auth status */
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
  /** True during login / signup / logout async operations */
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
  signup: (name: string, email: string, password: string) => Promise<void>;
  /** Local-only demo sign-in. Seeds an interesting progress state and routes
   *  past Baseline. Use logout() to exit. */
  loginAsDemo: () => void;
  logout: () => Promise<void>;
  clearError: () => void;
  /** Call once on app mount — wires onAuthStateChanged and returns unsubscribe */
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
  id: 'demo-local',
  name: 'Demo Trainer',
  email: 'demo@braincortex.local',
  xp: 0,
  level: 1,
  streak: 0,
  brainScore: 50,
  joinedAt: new Date().toISOString(),
};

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

  signup: async (name, email, password) => {
    set({ isLoading: true, authError: null });
    try {
      await signUpWithEmail(name, email, password);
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
    // Lazy require avoids a circular import at module-load time
    // (progressStore → utils → ... → authStore would cycle).
    const { applyDemoSnapshot } = require('../utils/demoData') as {
      applyDemoSnapshot: () => void;
    };
    applyDemoSnapshot();
    set({
      firebaseUser: null,
      user: DEMO_USER,
      isAuthenticated: true,
      isAuthLoaded: true,
      isDemo: true,
      authError: null,
      // Cloud sync is gated on isDemo so it never tries to push.
      cloudSyncResolved: true,
      cloudSyncError: null,
    });
  },

  logout: async () => {
    set({ isLoading: true, authError: null });
    try {
      if (get().isDemo) {
        // Pure-local sign-out: never call Firebase.
        const { useProgressStore } = require('../store/progressStore') as {
          useProgressStore: { getState: () => { reset: () => void } };
        };
        useProgressStore.getState().reset();
        set({
          firebaseUser: null,
          user: null,
          isAuthenticated: false,
          isDemo: false,
          cloudSyncResolved: false,
          cloudSyncError: null,
        });
      } else {
        await signOutUser();
      }
    } finally {
      set({ isLoading: false });
    }
  },

  clearError: () => set({ authError: null }),
}));
