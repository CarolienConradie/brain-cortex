// This file is committed as documentation only — the real firebase.ts reads
// from environment variables. To set up locally:
//   cp .env.example .env
// then fill in your Firebase project values from:
//   Firebase Console → Project settings → Your apps → SDK setup

import { initializeApp, getApps, getApp } from '@firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence } from '@firebase/auth';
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
