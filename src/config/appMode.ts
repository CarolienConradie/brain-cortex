/**
 * Which build this is, decided when the bundle is built rather than at run time.
 *
 * Brain Cortex ships as two web builds from one codebase:
 *
 *   - The app (brain-cortex.web.app): Firebase Auth + Firestore, for the owner
 *     and people they invite. There is no open sign-up.
 *   - The public demo (`npm run build:demo`, EXPO_PUBLIC_DEMO=1): no account,
 *     no Firebase at all. It opens straight into a seeded profile and keeps
 *     anything the visitor does in this browser only.
 *
 * babel-preset-expo inlines `process.env.EXPO_PUBLIC_*` when it builds the
 * bundle, and it only recognises that exact spelling. Read the variable through
 * a destructure or an alias and the demo build would silently ship as the app.
 */
export const IS_DEMO_BUILD = process.env.EXPO_PUBLIC_DEMO === '1';

/** The strip pinned to the top of every screen in the demo build. */
export const DEMO_BANNER_TEXT = 'Demo: nothing here is saved to an account.';

/** Shown wherever the app used to offer sign-up. */
export const INVITE_ONLY_MESSAGE =
  'Brain Cortex is invite-only, so there is no sign-up. If you have been invited, sign in with that account.';

/**
 * The id demo data is filed under, here and in both builds' "Continue as demo".
 * Never a real account's, so one signing in later doesn't inherit the demo's.
 */
export const DEMO_PLAYER_ID = 'demo-local';
