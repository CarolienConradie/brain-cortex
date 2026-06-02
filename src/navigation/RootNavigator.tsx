import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { useAuthStore } from '../store/authStore';
import { useCloudSync } from '../hooks/useCloudSync';
import { Colors } from '../constants/theme';

import AuthNavigator from './AuthNavigator';
import MainNavigator from './MainNavigator';
import ExerciseGameScreen from '../screens/exercises/ExerciseGameScreen';
import ResultsScreen from '../screens/exercises/ResultsScreen';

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

  // Keep local progress in sync with Firestore while signed in (no-op when out).
  useCloudSync();

  // Show loading screen until Firebase has resolved the persisted session
  if (!isAuthLoaded) {
    return <AuthLoadingScreen />;
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
      {isAuthenticated ? (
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
        </>
      ) : (
        // ── Unauthenticated screens ────────────────────────────────────────
        <Stack.Screen name="Auth" component={AuthNavigator} />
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
