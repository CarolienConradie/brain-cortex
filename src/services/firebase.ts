import { initializeApp, getApps, getApp } from '@firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence } from '@firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from '@firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey:            process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain:        process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId:         process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket:     process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId:             process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  measurementId:     process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Lazy init — defers Firebase creation until first auth operation, after the
// RN runtime and native modules are fully ready. Avoids "Component auth has
// not been registered yet" errors that fire when modules load at startup.
let _auth: ReturnType<typeof getAuth> | null = null;

export function getFirebaseAuth() {
  if (_auth) return _auth;
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  try {
    _auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch {
    _auth = getAuth(app);
  }
  return _auth;
}

// ─── Firestore (cloud sync) ──────────────────────────────────────────────────

let _db: Firestore | null = null;

export function getFirebaseDb(): Firestore {
  if (_db) return _db;
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  try {
    // Long-polling is the reliable transport for React Native / Expo Go.
    _db = initializeFirestore(app, {
      experimentalForceLongPolling: true,
      ignoreUndefinedProperties: true,
    });
  } catch {
    _db = getFirestore(app);
  }
  return _db;
}
