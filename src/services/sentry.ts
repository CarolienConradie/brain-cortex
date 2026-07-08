import * as Sentry from '@sentry/react-native';

/**
 * Init crash + error reporting. Silently no-ops when `EXPO_PUBLIC_SENTRY_DSN`
 * is unset — dev machines and preview builds don't need to configure Sentry.
 *
 * Public event surface deliberately small: `captureError` and `addBreadcrumb`.
 * If we need more we can re-export from here rather than sprinkling `import
 * * as Sentry` across the app.
 */
export function initSentry(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    // Only send events from production-ish builds by default. `__DEV__` is
    // React Native's dev flag; setting `enableInExpoDevelopment: true` would
    // flood the project with noise from every hot reload.
    enabled: !__DEV__,
    // Trace 10% of transactions in prod. Cheap under the free plan and enough
    // to see whether a slow release is a regression or a one-off.
    tracesSampleRate: 0.1,
    // Attach console.log/warn/error to events for context. Off by default in
    // Sentry v6+; on here because we log the interesting state transitions.
    attachStacktrace: true,
    // Redact anything that could contain user input from breadcrumbs.
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === 'ui.input') return null;
      return breadcrumb;
    },
  });
}

export function captureError(err: unknown, context?: Record<string, unknown>): void {
  if (context) Sentry.setContext('detail', context);
  Sentry.captureException(err);
}

export function addBreadcrumb(message: string, data?: Record<string, unknown>): void {
  Sentry.addBreadcrumb({ message, data, level: 'info' });
}

export { Sentry };
