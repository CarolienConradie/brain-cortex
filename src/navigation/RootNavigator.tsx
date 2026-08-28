import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { useAuthStore } from '../store/authStore';
import { useProgressStore } from '../store/progressStore';
import { useCloudSync } from '../hooks/useCloudSync';
import { Colors } from '../constants/theme';

import AuthNavigator from './AuthNavigator';
import MainNavigator from './MainNavigator';
import BaselineScreen from '../screens/onboarding/BaselineScreen';
import ExerciseGameScreen from '../screens/exercises/ExerciseGameScreen';
import ResultsScreen from '../screens/exercises/ResultsScreen';
import PuzzleScreen from '../screens/PuzzleScreen';
import BenchmarkScreen from '../screens/BenchmarkScreen';
import TimesTablesScreen from '../screens/exercises/TimesTablesScreen';
import BrainHealthScreen from '../screens/BrainHealthScreen';
import MistakesScreen from '../screens/MistakesScreen';
import ComponentGalleryScreen from '../screens/dev/ComponentGalleryScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** Branded loading screen shown while Firebase resolves persisted auth state. */
function AuthLoadingScreen() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={Colors.white} />
    </View>
  );
}

export default function RootNavigator() {
  const isAuthLoaded = useAuthStore((s) => s.isAuthLoaded);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const cloudSyncResolved = useAuthStore((s) => s.cloudSyncResolved);
  const baselineCompleted = useProgressStore((s) => s.baselineCompleted);
  const totalExercises = useProgressStore((s) => s.totalExercisesCompleted);

  // Keep local progress in sync with Firestore while signed in (no-op when out).
  useCloudSync();

  // Show loading screen until Firebase has resolved the persisted session
  if (!isAuthLoaded) {
    return <AuthLoadingScreen />;
  }

  // Local state alone would route a fresh install to the baseline test. But a
  // returning user reinstalling also starts fresh — so only when local looks
  // fresh do we wait for the cloud pull to disambiguate (avoids a flash of the
  // baseline test). Established users skip the wait and sync in the background.
  const localLooksFresh = !baselineCompleted && totalExercises === 0;
  if (isAuthenticated && localLooksFresh && !cloudSyncResolved) {
    return <AuthLoadingScreen />;
  }

  const needsBaseline = isAuthenticated && localLooksFresh;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
      {!isAuthenticated ? (
        // ── Unauthenticated ────────────────────────────────────────────────
        <Stack.Screen name="Auth" component={AuthNavigator} />
      ) : needsBaseline ? (
        // ── First-run calibration ──────────────────────────────────────────
        <Stack.Screen name="Baseline" component={BaselineScreen} />
      ) : (
        // ── Authenticated screens ──────────────────────────────────────────
        <>
          <Stack.Screen name="Main" component={MainNavigator} />
          <Stack.Screen
            name="ExerciseGame"
            component={ExerciseGameScreen}
            options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
          />
          <Stack.Screen
            name="Results"
            component={ResultsScreen}
            options={{ animation: 'fade_from_bottom', gestureEnabled: false }}
          />
          <Stack.Screen
            name="Puzzle"
            component={PuzzleScreen}
            options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
          />
          <Stack.Screen
            name="Benchmark"
            component={BenchmarkScreen}
            options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
          />
          <Stack.Screen
            name="TimesTables"
            component={TimesTablesScreen}
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="BrainHealth"
            component={BrainHealthScreen}
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="Mistakes"
            component={MistakesScreen}
            options={{ animation: 'slide_from_right' }}
          />
          {__DEV__ && (
            <Stack.Screen
              name="Gallery"
              component={ComponentGalleryScreen}
              options={{ animation: 'slide_from_bottom' }}
            />
          )}
        </>
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
