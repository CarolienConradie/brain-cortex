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

interface AuthState {
  /** Raw Firebase user — source of truth for auth status */
  firebaseUser: FirebaseUser | null;
  /** App-level profile derived from Firebase user + game defaults */
  user: User | null;
  isAuthenticated: boolean;
  /** True once the initial Firebase auth state check has resolved */
  isAuthLoaded: boolean;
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

export const useAuthStore = create<AuthState>((set, get) => ({
  firebaseUser: null,
  user: null,
  isAuthenticated: false,
  isAuthLoaded: false,
  isLoading: false,
  authError: null,
  cloudSyncResolved: false,
  cloudSyncError: null,

  setCloudSyncResolved: (resolved) => set({ cloudSyncResolved: resolved }),
  setCloudSyncError: (error) => set({ cloudSyncError: error }),

  initAuthListener: () => {
    const unsubscribe = subscribeToAuthState((firebaseUser) => {
      set({
        firebaseUser,
        user: firebaseUser ? buildUserProfile(firebaseUser) : null,
        isAuthenticated: !!firebaseUser,
        isAuthLoaded: true,
        // Each auth change re-gates on a fresh cloud sync.
        cloudSyncResolved: false,
      });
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

  logout: async () => {
    set({ isLoading: true, authError: null });
    try {
      await signOutUser();
    } finally {
      set({ isLoading: false });
    }
  },

  clearError: () => set({ authError: null }),
}));
