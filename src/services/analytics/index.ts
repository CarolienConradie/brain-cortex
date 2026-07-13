import type { AnalyticsEvent } from './events';
import { addBreadcrumb } from '../sentry';

export type { AnalyticsEvent, AnalyticsEventType } from './events';

// Provider interface. Real providers (PostHog, Amplitude) plug in by
// implementing this and passing to `initAnalytics`. Default provider is a
// no-op that also drops a Sentry breadcrumb so events show up in crash
// context for free.

export interface AnalyticsProvider {
  identify?(userId: string, traits?: Record<string, unknown>): void;
  track(event: AnalyticsEvent): void;
  reset?(): void;
}

const breadcrumbOnly: AnalyticsProvider = {
  track(event) {
    // Strip `type` from data so the breadcrumb category reads cleanly.
    const { type, ...data } = event;
    addBreadcrumb(`analytics: ${type}`, data as Record<string, unknown>);
  },
};

let provider: AnalyticsProvider = breadcrumbOnly;

/**
 * Wire a real analytics provider. Call once at app start, after `initSentry`.
 * Safe to skip — the default breadcrumb-only provider is a valid choice for
 * dev/preview builds.
 */
export function initAnalytics(next: AnalyticsProvider): void {
  provider = next;
}

/** Fire an event. Cheap when no real provider is wired. */
export function track(event: AnalyticsEvent): void {
  try {
    provider.track(event);
  } catch (err) {
    // Analytics must never crash the app. Swallow and drop a Sentry breadcrumb.
    addBreadcrumb('analytics: provider threw', { message: String(err) });
  }
}

export function identify(userId: string, traits?: Record<string, unknown>): void {
  provider.identify?.(userId, traits);
}

export function resetAnalytics(): void {
  provider.reset?.();
}
