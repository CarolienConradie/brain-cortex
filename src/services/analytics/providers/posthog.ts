import PostHog from 'posthog-react-native';
import type { AnalyticsProvider, AnalyticsEvent } from '../index';

/**
 * PostHog provider. Reads `EXPO_PUBLIC_POSTHOG_API_KEY` and (optionally)
 * `EXPO_PUBLIC_POSTHOG_HOST`. Returns `null` when the key isn't set so the
 * caller can fall through to the default breadcrumb-only provider — no need
 * for dev builds or PR previews to configure PostHog.
 */
export function createPostHogProvider(): AnalyticsProvider | null {
  const apiKey = process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
  if (!apiKey) return null;

  const host = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';

  const client = new PostHog(apiKey, {
    host,
    // Automatic session recording and heatmaps are off by default in RN; we
    // want event capture only. Screen tracking wired via React Navigation
    // is a separate opt-in — kept off here to keep this file surgical.
    captureAppLifecycleEvents: true,
    flushAt: 20,
    flushInterval: 30_000,
  });

  return {
    identify(userId, traits) {
      client.identify(userId, (traits ?? {}) as Record<string, any>);
    },
    track(event: AnalyticsEvent) {
      // Split `type` off the payload — PostHog wants the event name as the
      // first arg and everything else as properties.
      const { type, ...properties } = event;
      client.capture(type, properties as Record<string, any>);
    },
    reset() {
      client.reset();
    },
  };
}
