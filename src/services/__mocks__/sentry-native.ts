// Jest mock for @sentry/react-native so unit tests don't try to load the
// real ESM native module. Only the surface used by `src/services/sentry.ts`
// is stubbed.

export const init = () => {};
export const captureException = () => {};
export const captureMessage = () => {};
export const setContext = () => {};
export const addBreadcrumb = () => {};
export const wrap = <T>(x: T): T => x;
