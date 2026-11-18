import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithCredential,
  User as FirebaseUser,
} from '@firebase/auth';
import { getFirebaseAuth } from './firebase';

// ─── Error mapping ────────────────────────────────────────────────────────────

const ERROR_MESSAGES: Record<string, string> = {
  'auth/email-already-in-use':  'An account with this email already exists.',
  'auth/invalid-email':          'Please enter a valid email address.',
  'auth/user-not-found':         'No account found with this email.',
  'auth/wrong-password':         'Incorrect password. Please try again.',
  'auth/invalid-credential':     'Invalid email or password.',
  'auth/weak-password':          'Password must be at least 6 characters.',
  'auth/network-request-failed': 'Network error. Check your connection.',
  'auth/too-many-requests':      'Too many attempts. Please try again later.',
  'auth/user-disabled':          'This account has been disabled.',
  'auth/operation-not-allowed':  'Email sign-in is not enabled.',
  'auth/requires-recent-login':  'Please sign in again to continue.',
  'auth/popup-closed-by-user':   'Sign-in was cancelled.',
  // What Firebase answers when sign-up is disabled and a Google account that
  // was never invited tries to sign in (which would otherwise create it).
  'auth/admin-restricted-operation':
    'Brain Cortex is invite-only, and this account has not been invited.',
};

export function getFriendlyAuthError(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code: string }).code;
    if (ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
    return __DEV__
      ? `Firebase error: ${code}`
      : 'Something went wrong. Please try again.';
  }
  if (error instanceof Error) {
    return __DEV__ ? error.message : 'Something went wrong. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}

// ─── Auth operations ──────────────────────────────────────────────────────────

// There is deliberately no sign-up. Brain Cortex is invite-only: accounts are
// created by the owner in the Firebase console, and "Enable create (sign-up)"
// is off there, so the client could not create one even if it tried.

export async function signInWithEmail(
  email: string,
  password: string
): Promise<FirebaseUser> {
  const auth = getFirebaseAuth();
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  return user;
}

export async function signInWithGoogleCredential(idToken: string): Promise<FirebaseUser> {
  const auth = getFirebaseAuth();
  const credential = GoogleAuthProvider.credential(idToken);
  const { user } = await signInWithCredential(auth, credential);
  return user;
}

export async function signOutUser(): Promise<void> {
  await signOut(getFirebaseAuth());
}

/** Subscribe to auth state. Returns the unsubscribe function. */
export function subscribeToAuthState(
  callback: (user: FirebaseUser | null) => void
): () => void {
  return onAuthStateChanged(getFirebaseAuth(), callback);
}
