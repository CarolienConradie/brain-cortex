# Changelog

Human-readable notes on what changed. Sections group by intent (feature, refactor, infra), not by semver.

## Unreleased

### Public demo build, and invite-only accounts
- `EXPO_PUBLIC_DEMO=1` (`npm run build:demo`) builds a demo that never initialises Firebase, has no sign-in screen, opens on the seeded profile under a "Demo — nothing here is saved to an account." banner, and keeps progress in the browser only. Sign Out becomes Reset Demo. PostHog is off in that build.
- A second Firebase Hosting target, `demo` (site `brain-cortex-demo`, from `dist-demo/`), with `npm run deploy:demo`. `deploy:web` and CI now deploy the `app` target only.
- Sign-up is gone: no Signup screen or route, no `signup` action. Welcome and Login say accounts are invite-only, and an uninvited Google sign-in (`auth/admin-restricted-operation`) gets the same explanation.
- Metro's cache is keyed on the demo flag. Before that, building the demo and then the app produced the identical bundle, so `deploy:web` could have shipped the demo to production.
- A demo session no longer uploads research sessions to Firestore when the research box is ticked.
- CI: the deploy job skips with a warning when `FIREBASE_SERVICE_ACCOUNT` is missing instead of failing, and the check job also builds the demo.

### Adaptive engine — closed all ADR-0003 follow-ups
- Wilson lower-bound gate on promotion (one-sided 90%, floor 0.80). 3 sessions at 85% no longer promotes; 5 sessions at 90% still does. Aggregates over the window as a single binomial sample so the interval width scales with evidence.
- Per-engine per-level `parTimeMs`. Speed signal now reflects what each game and level actually demands — Mental Math at medium and Number Memory at medium no longer share one reference pace.
- Exponential recency weighting on the assessment window (`RECENCY_DECAY = 0.8`). Stops a stale hot streak from blocking a demotion; a strong recent turnaround is felt before the trailing average catches up.
- Session-level plausibility floor (`MIN_PLAUSIBLE_AVG_RESPONSE_MS = 400`) drops rage-tap / backgrounded-app noise from promotion decisions.
- `wilsonLowerBound(k, n, z)` is exported and unit-tested.

### `progressStore` sliced into 4 pure modules
- `progress/dates.ts` — `todayStr`, `yesterdayStr` (local-time to prevent overnight-streak-loss bugs).
- `progress/streaks.ts` — `applyStreakBonus`, `nextStreakAfterActivity`, `resolveStreakBreak`, `applyRestDay`.
- `progress/achievements.ts` — `evaluateAchievements(ctx, alreadyUnlocked)` replacing the 20-line imperative check block.
- `progress/levelUnlocks.ts` — `evaluateLevelUnlock(...)` with the ratchet invariant and auto-advance rule documented.
- `progress/levelBests.ts` — `applyLevelBest(prev, result)` producing the Results-screen `BestDelta` contract.
- Zero callsite churn — `useProgressStore()`, `recordExercise(...)`, etc. all unchanged. `recordExercise`'s atomic `set()` preserved.
- 29 dedicated tests across the 5 modules.

### Product features shipped as pure logic + hook
- **Rest day** — `applyRestDay` in `progress/streaks.ts` and `useRestDay()` hook. Player can spend a banked shield to cover today without training; distinct from the automatic streak-break recovery. Fires `streak_extended` analytics.
- **Weekly summary** — `buildWeeklySummary({ history, today })` in `utils/weeklyReport.ts` and `useWeeklySummary()` hook. Returns sessions/minutes/accuracy for this-week vs last-week, `topDomain`, `mostImprovedDomain`, and a presentable `headline` ready for a hero card or push notification. Most-improved requires the domain be played in *both* weeks to prevent fake "improvements from 0."

### Observability
- **Sentry** wired at App root (`Sentry.wrap`), `ErrorBoundary.componentDidCatch` forwards to `captureError` with `componentStack`. Skips init when `EXPO_PUBLIC_SENTRY_DSN` is unset. Jest mock in `src/services/__mocks__/sentry-native.ts` so tests never load the ESM native module.
- **Analytics pipeline** — 14-event typed union in `src/services/analytics/events.ts`; `track()` never throws; default provider drops each event as a Sentry breadcrumb for free.
- **8 events wired at real emit sites**: `session_start`, `session_complete`, `question_answered`, `difficulty_promoted`/`demoted`, `level_unlocked`, `achievement_unlocked`, `streak_extended`, `streak_broken` (with `usedShield` flag).
- **PostHog provider** — `createPostHogProvider()` reads `EXPO_PUBLIC_POSTHOG_API_KEY`. Bound to auth: `identify(uid, { email })` on sign-in, `resetAnalytics()` on sign-out.

### Screen decomposition
- `Stopwatch` extracted from `ExerciseGameScreen` into its own memoised component.
- 5 pure setup helpers moved to `screens/exercises/gameSetup.ts`: `getQuestionCount`, `resolveEnginePool`, `resolveLevelSpec`, `resolveQuestionVector`, `generateNonDuplicateQuestion`. 15 unit tests.
- The god-hook extraction (`useGameSession`, `GamePhaseView`, `QuestionRenderer`) remains outstanding — needs live gameplay to verify.

### Infra
- **CI** — GitHub Actions running `tsc --noEmit` + ESLint + Jest with coverage on PR and main.
- **`.nvmrc`** pins Node 20 (Expo 54 needs ≥ 18).
- **ESLint 9** flat config using `eslint-config-expo/flat`. 0 errors, 59 warnings (all incrementally clean-uppable).
- **Type fixes** to unblock TypeScript: added `lastMarathonDate`/`marathonStreak` to `ProgressState`, added missing fields to demo snapshot, cast the community-average marker `left` to `` `${number}%` ``.
- **Test fixes** for level curves extended to 12 (memory, analogies), scheduler test now checks the domain (not the specific engine), engines test now requires only 1 visible engine per domain.

### Docs
- `docs/pages/architecture.mdx` — Mermaid diagrams (high-level + session lifecycle) + folder responsibility table + reading order.
- **ADR-0001** — Zustand for client state.
- **ADR-0002** — Engine registry for games.
- **ADR-0003** — Adaptive difficulty as a weighted heuristic. All four documented follow-ups shipped and struck-through.

### Test coverage
**323 → 390 tests** (+67 across 12 new modules).

### Pre-existing issues surfaced (not silently changed)
- Streak bonus caps at +90%, not +100% as the comment claims. Documented in the test; product call to make on which reading is intended.
- 11 of 16 engines are marked `hidden: true`. Bundle-size question — either unhide the ready ones or delete the code.
