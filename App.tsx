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
import { initAnalytics } from './src/services/analytics';
import { createPostHogProvider } from './src/services/analytics/providers/posthog';
import { initRecentItems } from './src/store/recentItemsPersistence';
import { initFactMastery } from './src/store/factMasteryStore';
import DemoBanner from './src/components/DemoBanner';
import { IS_DEMO_BUILD } from './src/config/appMode';
import { activeScheme } from './src/constants/appearance';

// Fire before the component tree mounts so errors during render are captured.
initSentry();

// Point the Times Tables engine at the persisted per-fact mastery record.
initFactMastery();

// Wire the analytics provider if a key is configured. Without a key,
// `createPostHogProvider` returns null and the default breadcrumb-only
// provider stays in place, dev/preview builds don't need PostHog. The public
// demo never sends events: strangers clicking around would bury real usage.
const posthog = IS_DEMO_BUILD ? null : createPostHogProvider();
if (posthog) initAnalytics(posthog);

function AppRoot() {
  const initAuthListener = useAuthStore((s) => s.initAuthListener);

  // Re-apply the daily reminder schedule on launch (if the user enabled it).
  useDailyReminder();

  useEffect(() => {
    // Wire up Firebase onAuthStateChanged, returns the unsubscribe function.
    // In the demo build this seeds the demo profile instead; no Firebase.
    const unsubscribe = initAuthListener();
    return unsubscribe;
  }, []);

  useEffect(() => {
    // Restore which bank items were shown recently, so word-bank exercises
    // don't hand back the same questions every day.
    void initRecentItems();
  }, []);

  return (
    <SafeAreaProvider>
      <NavigationContainer
        documentTitle={{
          // Web tab title, without this, nested navigators resolve to "undefined".
          formatter: (options) =>
            options?.title ? `${options.title} · Brain Cortex` : 'Brain Cortex',
        }}
      >
        <StatusBar style={activeScheme() === 'dark' ? 'light' : 'dark'} />
        <WebFrame>
          {IS_DEMO_BUILD && <DemoBanner />}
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
