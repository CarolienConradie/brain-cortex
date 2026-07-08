import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import RootNavigator from './src/navigation/RootNavigator';
import ErrorBoundary from './src/components/ErrorBoundary';
import WebFrame from './src/components/WebFrame';
import { useAuthStore } from './src/store/authStore';
import { useDailyReminder } from './src/hooks/useDailyReminder';
import { initSentry, Sentry } from './src/services/sentry';

// Fire before the component tree mounts so errors during render are captured.
initSentry();

function AppRoot() {
  const initAuthListener = useAuthStore((s) => s.initAuthListener);

  // Re-apply the daily reminder schedule on launch (if the user enabled it).
  useDailyReminder();

  useEffect(() => {
    // Wire up Firebase onAuthStateChanged — returns the unsubscribe function
    const unsubscribe = initAuthListener();
    return unsubscribe;
  }, []);

  return (
    <SafeAreaProvider>
      <NavigationContainer
        documentTitle={{
          // Web tab title — without this, nested navigators resolve to "undefined".
          formatter: (options) =>
            options?.title ? `${options.title} · Brain Cortex` : 'Brain Cortex',
        }}
      >
        <StatusBar style="auto" />
        <WebFrame>
          <ErrorBoundary>
            <RootNavigator />
          </ErrorBoundary>
        </WebFrame>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

// Sentry.wrap adds native crash + JS error + performance context. It's a no-op
// on web when Sentry is unconfigured, so safe to keep unconditionally.
export default Sentry.wrap(AppRoot);
