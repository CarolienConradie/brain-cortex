import fs from 'fs';
import path from 'path';
import type { QuestionResult, SessionResult } from '../../types';

/**
 * The public demo build (EXPO_PUBLIC_DEMO=1) and the invite-only app are the
 * same code, split by one flag read when the bundle is built. These tests load
 * the app's modules fresh under each value of the flag, with every Firebase
 * entry point replaced by a spy, and check what each build actually does.
 */

jest.mock('@firebase/app', () => ({
  initializeApp: jest.fn(() => ({})),
  getApps: jest.fn(() => []),
  getApp: jest.fn(() => ({})),
}));
jest.mock('@firebase/auth', () => ({
  initializeAuth: jest.fn(() => ({})),
  getAuth: jest.fn(() => ({})),
  getReactNativePersistence: jest.fn(),
  onAuthStateChanged: jest.fn(() => () => {}),
  signInWithEmailAndPassword: jest.fn(),
  signInWithCredential: jest.fn(),
  signOut: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  GoogleAuthProvider: { credential: jest.fn() },
}));
jest.mock('@firebase/firestore', () => ({
  initializeFirestore: jest.fn(() => ({})),
  getFirestore: jest.fn(() => ({})),
  doc: jest.fn(),
  getDoc: jest.fn(),
  setDoc: jest.fn(async () => {}),
  serverTimestamp: jest.fn(),
}));

type Mod = Record<string, unknown>;

interface Loaded {
  appMode: typeof import('../appMode');
  firebase: typeof import('../../services/firebase');
  auth: typeof import('../../services/auth');
  authStore: typeof import('../../store/authStore');
  progress: typeof import('../../store/progressStore');
  factMastery: typeof import('../../store/factMasteryStore');
  mistakes: typeof import('../../store/mistakeStore');
  eventLog: typeof import('../../store/eventLogStore');
  demoData: typeof import('../../utils/demoData');
  firebaseModules: Mod[];
}

/** Load the app's modules from scratch with EXPO_PUBLIC_DEMO set (or not). */
function load(demo: boolean): Loaded {
  if (demo) process.env.EXPO_PUBLIC_DEMO = '1';
  else delete process.env.EXPO_PUBLIC_DEMO;

  // A fresh registry, not isolateModules: authStore requires demoData lazily,
  // after load() returns, and that require has to land in the same registry.
  jest.resetModules();
  return {
    appMode: require('../appMode'),
    firebase: require('../../services/firebase'),
    auth: require('../../services/auth'),
    authStore: require('../../store/authStore'),
    progress: require('../../store/progressStore'),
    factMastery: require('../../store/factMasteryStore'),
    mistakes: require('../../store/mistakeStore'),
    eventLog: require('../../store/eventLogStore'),
    demoData: require('../../utils/demoData'),
    firebaseModules: [
      require('@firebase/app'),
      require('@firebase/auth'),
      require('@firebase/firestore'),
    ],
  };
}

/** Every Firebase function that was called, by name. Empty means untouched. */
function firebaseCalls(mods: Mod[]): string[] {
  const called: string[] = [];
  mods.forEach((mod) =>
    Object.entries(mod).forEach(([name, value]) => {
      if (jest.isMockFunction(value) && value.mock.calls.length > 0) called.push(name);
      if (name === 'GoogleAuthProvider') {
        const credential = (value as { credential: jest.Mock }).credential;
        if (credential.mock.calls.length > 0) called.push('GoogleAuthProvider.credential');
      }
    }),
  );
  return called;
}

async function until(check: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 10));
  }
}

const question: QuestionResult = {
  question: { id: 'q', displayText: '7 × 8' },
  exerciseType: 'times-tables',
  userAnswerLabel: '56',
  correctAnswerLabel: '56',
  isCorrect: true,
  responseTimeMs: 1_500,
  pointsEarned: 100,
  parTimeMs: 6_000,
  difficulty: 'medium',
};

const finishedSession: SessionResult = {
  exerciseType: 'times-tables',
  difficulty: 'medium',
  questions: [question, question],
  totalScore: 200,
  accuracy: 1,
  avgResponseTimeMs: 1_500,
  totalDurationMs: 12_000,
  xpEarned: 50,
  completedAt: new Date().toISOString(),
};

const ORIGINAL_DEMO_ENV = process.env.EXPO_PUBLIC_DEMO;
beforeAll(() => {
  (global as { __DEV__?: boolean }).__DEV__ = false;
});
afterAll(() => {
  if (ORIGINAL_DEMO_ENV === undefined) delete process.env.EXPO_PUBLIC_DEMO;
  else process.env.EXPO_PUBLIC_DEMO = ORIGINAL_DEMO_ENV;
});

describe('demo build (EXPO_PUBLIC_DEMO=1)', () => {
  let app: Loaded;

  beforeEach(async () => {
    app = load(true);
    app.authStore.useAuthStore.getState().initAuthListener();
    await until(() => app.authStore.useAuthStore.getState().isAuthenticated);
  });

  it('reads the flag', () => {
    expect(app.appMode.IS_DEMO_BUILD).toBe(true);
  });

  it('opens straight into the demo profile without calling Firebase', () => {
    const auth = app.authStore.useAuthStore.getState();
    expect(auth).toMatchObject({ isAuthLoaded: true, isDemo: true, firebaseUser: null });
    expect(auth.user?.id).toBe('demo-local');
    expect(firebaseCalls(app.firebaseModules)).toEqual([]);
  });

  it('seeds a lived-in profile: XP, a streak, and progress on several ladders', () => {
    const p = app.progress.useProgressStore.getState();
    expect(p.xp).toBeGreaterThan(0);
    expect(p.streak).toBeGreaterThan(0);
    expect(p.baselineCompleted).toBe(true);
    const climbed = Object.values(p.exerciseLevels).filter((l) => (l?.highestUnlocked ?? 1) > 1);
    expect(climbed.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(app.factMastery.useFactMasteryStore.getState().stats).length).toBeGreaterThan(0);
    expect(app.mistakes.useMistakeStore.getState().mistakes.length).toBeGreaterThan(0);
  });

  it('keeps progress local, even with the research upload switched on', async () => {
    app.progress.useProgressStore.getState().setResearchConsent(true);
    app.progress.useProgressStore.getState().recordExercise(finishedSession);
    app.eventLog.useEventLogStore.getState().logSession(finishedSession, 'train', Date.now() - 12_000);
    await new Promise((r) => setTimeout(r, 20));

    expect(app.eventLog.useEventLogStore.getState().sessions).toHaveLength(1);
    expect(firebaseCalls(app.firebaseModules)).toEqual([]);
  });

  it('turns sign-out into a reset back to the seeded profile', async () => {
    const seededXp = app.progress.useProgressStore.getState().xp;
    app.progress.useProgressStore.getState().recordExercise(finishedSession);
    expect(app.progress.useProgressStore.getState().xp).toBeGreaterThan(seededXp);

    await app.authStore.useAuthStore.getState().logout();

    expect(app.progress.useProgressStore.getState().xp).toBe(seededXp);
    expect(app.authStore.useAuthStore.getState()).toMatchObject({ isAuthenticated: true, isDemo: true });
    expect(firebaseCalls(app.firebaseModules)).toEqual([]);
  });

  it('refuses to initialise Firebase at all', () => {
    expect(() => app.firebase.getFirebaseAuth()).toThrow(/demo build/);
    expect(() => app.firebase.getFirebaseDb()).toThrow(/demo build/);
    expect(firebaseCalls(app.firebaseModules)).toEqual([]);
  });
});

describe('invite-only app (flag off)', () => {
  let app: Loaded;

  beforeEach(() => {
    app = load(false);
  });

  it('reads the flag as off when it is unset', () => {
    expect(app.appMode.IS_DEMO_BUILD).toBe(false);
  });

  it('still wires Firebase auth exactly as before', () => {
    app.authStore.useAuthStore.getState().initAuthListener();
    const names = firebaseCalls(app.firebaseModules);
    expect(names).toContain('onAuthStateChanged');
    expect(names).toContain('initializeApp');
  });

  it('offers no way to create an account', () => {
    expect('signup' in app.authStore.useAuthStore.getState()).toBe(false);
    expect('signUpWithEmail' in app.auth).toBe(false);
  });

  it('explains an uninvited Google sign-in as invite-only', () => {
    expect(app.auth.getFriendlyAuthError({ code: 'auth/admin-restricted-operation' }))
      .toMatch(/invite-only/);
  });
});

describe('sign-up is gone from the screens', () => {
  const root = path.resolve(__dirname, '../../..');
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

  function sourceFiles(dir: string, out: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '__tests__') sourceFiles(p, out);
      } else if (/\.tsx?$/.test(entry.name)) out.push(p);
    }
    return out;
  }

  it('has no Signup route, screen or account-creation call left in the app', () => {
    const offenders = [...sourceFiles(path.join(root, 'src')), path.join(root, 'App.tsx')]
      .filter((f) => /['"]Signup['"]|SignupScreen|createUserWithEmailAndPassword/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('tells visitors on Welcome and Login that accounts are invite-only', () => {
    expect(read('src/screens/WelcomeScreen.tsx')).toContain('{INVITE_ONLY_MESSAGE}');
    expect(read('src/screens/LoginScreen.tsx')).toContain('{INVITE_ONLY_MESSAGE}');
  });

  it('keeps a separate Metro cache per build', () => {
    // Without this, building the demo and then the app produced the identical
    // bundle: Metro reused the transform with EXPO_PUBLIC_DEMO already inlined.
    expect(read('metro.config.js')).toMatch(
      /config\.cacheVersion\s*=[\s\S]*process\.env\.EXPO_PUBLIC_DEMO === '1'/,
    );
  });

  it('shows the demo banner only in the demo build', () => {
    expect(read('App.tsx')).toContain('{IS_DEMO_BUILD && <DemoBanner />}');
    expect(read('src/config/appMode.ts')).toContain(
      "DEMO_BANNER_TEXT = 'Demo — nothing here is saved to an account.'",
    );
  });
});
