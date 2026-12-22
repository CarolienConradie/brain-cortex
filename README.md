# Brain Cortex

Adaptive brain-training app across five cognitive domains, with per-exercise mastery ladders, streaks and an opt-in research export.

[![CI](https://github.com/CarolienConradie/brain-cortex/actions/workflows/ci.yml/badge.svg)](https://github.com/CarolienConradie/brain-cortex/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

> **Status: work in progress, and a personal passion project.** This is a solo
> side project I build in my own time, outside of client work. It runs and is
> still being developed, but it is not a finished commercial product: no public
> release, no store listing, and the exercise set is whatever I have got round to
> adding. Expect rough edges and breaking changes.
>
> It is one of several projects I work on. Some are open source; the rest stay
> private while they are in flight. I am happy to walk through any of them, or
> share read-only access, on request.

## Features

- **7 playable exercises across 5 cognitive domains**, built as pluggable "exercise engines":
  - ⚡ Speed: Mental Math, Times Tables
  - 🧩 Reasoning: Pattern Finder
  - 🧠 Memory: Memory Recall
  - 🎯 Attention: Wide Vision, Stroop Test
  - 🔤 Language: Analogies
  - Eleven earlier engines (Quick Add, Odd One Out, Equation Fix, Word Match, Spelling and others) were retired as newer exercises superseded them; they stay registered but hidden, so old sessions still render
- **Per-exercise level ladders**: every exercise has its own ordered set of **levels** (`LevelSpec`), each a `DifficultyVector` of generation knobs (item count, distractors, hint level, par and study time, abstraction, extra rules) plus an `UnlockCriteria` (sessions, accuracy, streak, no-hint completions, boss wins, speed, items mastered), with boss rounds flagged on the level itself. Higher levels add new *mechanics*, not just bigger numbers, e.g. memory L4 switches to reverse-order recall, and Stroop L4 switches the question from the ink colour to the word itself
- **Mastery-based unlocking**: the next level opens only when you actually demonstrate it. The level row shows live blocker chips ("2/4 sessions · 84/85% accuracy · streak 0/2") so you always know what's missing
- **Boss rounds**: flagged levels run longer (15 questions) with a 👑 Boss badge in the session header, and boss wins count towards the `bossWinsRequired` unlock criterion
- **Mixed sessions**: each workout rotates through *all* of a domain's exercises, each at your own level in it. Only the questions from the exercise you launched count towards its next level
- **Speed, not time limits**: there's no countdown; a stopwatch counts up and you earn **speed points** for answering faster (slower never penalises, only earns less)
- **Onboarding baseline + weekly check-in**: a first-run calibration sets your starting point, and a *fixed* weekly benchmark (same tasks, same difficulty) is the clean, comparable measure of whether you're actually getting faster
- **Personalized daily planner**: one balanced set (one exercise per domain), weakness-first and rotated
- **Puzzle of the Day**: a tap-in, timed multi-step reasoning challenge for bonus XP
- **Gamification**: XP, user level, daily streaks with recovery shields, and achievements across three rarities (distinct from the per-exercise level ladders)
- **Progress chart**: weekly sessions and accuracy plotted over the last 8 weeks
- **Rusty skill nudges**: Home surfaces exercises you haven't played in 5+ days (only if you've already levelled past L1) so hard-won skills don't decay
- **Celebrations & haptics**: level-up confetti on the Results screen, plus haptic feedback on correct/incorrect answers and key interactions (iOS/Android)
- **Mastery summary**: Profile shows an aggregate view of every progression: fraction unlocked, boss sessions, no-hint clears
- **Analytics dashboard**: per-domain scores, 7-day charts, accuracy/score trends, and a **Speed Trend** (recent answer speed vs your first sessions)
- **Habit features**: a training-streak calendar, share cards, and a smart daily reminder
- **Cloud sync**: progress backs up to Firestore, restores on reinstall / new device, and combines sessions played on different devices (local-first; works offline; accounts isolated on sign-out)
- **Research mode (opt-in)**: pseudonymous per-session data saved to Firestore, plus in-app CSV/JSON export, feeding the [`/analysis`](./analysis) data-science pipeline. Each session carries the player's Firebase user id and every question with its answer, but no name or email. Turning research off stops new uploads; sessions already sent stay, and can only be deleted from the Firebase console
- **Runs on iOS, Android, and Web** (Expo + react-native-web)
- **Invite-only accounts**: there is no sign-up. Accounts are created in the Firebase console and "Enable create (sign-up)" is off, so the Welcome and Login screens say so instead of offering one
- **Demo mode**: a *Continue as demo* button on the Welcome screen routes past Firebase and seeds a deterministic progress snapshot (Lv 5, 6-day streak, Times Tables at L4, Memory Recall at L3, Wide Vision at L2) so you can show the system off in one tap
- **Public demo build**: the same app built with `EXPO_PUBLIC_DEMO=1`. No account, no Firebase, opens straight onto the seeded profile under a "nothing here is saved" banner, and is served from its own Firebase Hosting site (see [Public demo build](#public-demo-build))

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | [Expo](https://expo.dev) SDK 54 / React Native 0.81 |
| Language | TypeScript |
| State | [Zustand](https://github.com/pmndrs/zustand) v5 + AsyncStorage persistence |
| Auth | Firebase Auth (email/password + Google) via Firebase JS SDK 10 |
| Cloud | Firestore (progress sync + opt-in research session log) |
| Charts | [victory-native](https://nearform.com/open-source/victory/docs/introduction/native) v36 + react-native-svg |
| Navigation | React Navigation v7 (native stack + bottom tabs) |
| Web | react-native-web (shareable PWA build) |

## Getting Started

### Prerequisites

- Node 22 (pinned in `.nvmrc`)
- [Expo Go](https://expo.dev/go) on your phone **or** an iOS/Android simulator

### Install

```bash
git clone https://github.com/CarolienConradie/brain-cortex.git
cd brain-cortex
npm install
```

### Firebase setup

1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com)
2. Enable **Email/Password** authentication
3. Enable **Cloud Firestore** (for cross-device progress sync) and publish the rules from [`firestore.rules`](./firestore.rules) so each user can only access their own document
4. Copy the env template and fill in your project values:
   ```bash
   cp .env.example .env
   ```
5. Paste the values from **Firebase Console → Project settings → Your apps → SDK setup** into `.env`

> Cloud sync is **optional**: the app is local-first and works fully offline. If Firestore isn't enabled, progress simply stays on-device.

### Run (Expo Go)

```bash
npx expo start
```

Scan the QR code with Expo Go, or press `i` / `a` for a simulator. Quickest, but it's tethered to the dev server and some native features (notifications) are limited.

### Run standalone on a physical device

These commands need **Node 22** (Node 16 throws `ReadableStream` errors). With nvm, `nvm install && nvm use` reads the version from `.nvmrc`.

**iPhone: free, via Xcode (your own device, ~7-day expiry):**

1. Install **Xcode** (Mac App Store) → open once → `xcode-select --install`
2. Xcode → Settings → Accounts → add your (free) Apple ID
3. Plug in the iPhone, unlock, **Trust This Computer**
4. Build & install (JS bundled, runs untethered):
   ```bash
   npx expo run:ios --device --configuration Release
   ```
   Pick your **Personal Team** if prompted to sign. If signing fails, open `ios/*.xcworkspace` in Xcode → target → Signing & Capabilities → "Automatically manage signing" → your team → rebuild.
5. On the phone: Settings → General → **VPN & Device Management** → trust the developer cert
6. Re-run step 4 weekly to refresh (free Apple-account limit)

> Apple requires a **paid Developer account ($99/yr)** to install on a device via EAS cloud / TestFlight. The local Xcode build above is the free alternative.

**TestFlight / store builds (paid Apple account):** profiles are configured in [`eas.json`](./eas.json).

```bash
npm i -g eas-cli && eas login
eas build -p ios --profile production   # or: -p android --profile preview  (free APK)
eas submit -p ios
```

> **Android** is free end-to-end: `eas build -p android --profile preview` produces an installable APK, with no store and no Apple fees.

The generated `ios/` and `android/` folders (from `expo run` / `prebuild`) are gitignored. Don't commit them.

## Public demo build

The public demo is this codebase built with `EXPO_PUBLIC_DEMO=1` (read in [`src/config/appMode.ts`](src/config/appMode.ts)). In that build:

- Firebase is never initialised; `getFirebaseAuth()` and `getFirebaseDb()` throw if anything tries.
- There is no sign-in screen. The app opens on the seeded demo profile, the same on every visit.
- Progress lives in the browser only, and **Reset Demo** on the Profile screen starts it over.
- PostHog analytics are off, so visitors don't mix with real usage.

```bash
npm run build:demo     # → dist-demo/
npm run deploy:demo    # build, then deploy to the `demo` hosting target
```

`firebase.json` has two hosting targets, mapped in `.firebaserc`: `app` (site `brain-cortex`, from `dist/`) and `demo` (site `brain-cortex-demo`, from `dist-demo/`). `deploy:web` and CI deploy only `app`; the demo is deployed by hand.

Metro's cache is keyed on the flag (see `metro.config.js`), so building one after the other never mixes them up.

## Project Structure

```
src/
├── components/       # Shared UI components (Card, ProgressBar, PrimaryButton …)
├── constants/        # Theme tokens (colors, spacing, typography)
├── navigation/       # Stack + tab navigators
├── screens/          # Screen components
│   ├── exercises/    # Game screen, exercise list, results
│   │   ├── session.ts          # A training session: what to ask, how hard, what an answer is worth
│   │   ├── sessionStores.ts    # Opens a session for the player and saves what comes out of it
│   │   ├── marathon.ts         # Which five exercises the day's Marathon asks
│   │   ├── questionView.ts     # How any question is worded, drawn and answered
│   │   └── launchParams.ts     # Opening an exercise from the day's plan
│   └── quiz/         # The fixed quiz behind the baseline and the weekly check-in
├── services/         # Firebase auth, session upload
│   └── cloudSync.ts  # When to pull, merge and push (sync.ts does the Firestore calls)
├── store/            # Zustand stores (auth, progress, workout, settings, calibration, mistakes, fact mastery, event log)
│   └── playerData.ts # Everything that belongs to a player: load, clear, replace, merge
├── types/            # Shared TypeScript types
└── utils/
    ├── engines/
    │   ├── *.ts                # One ExerciseEngine per exercise type
    │   ├── levelSpec.ts        # DifficultyVector / UnlockCriteria / LevelSpec schema
    │   ├── progressions.ts     # Per-type progression registry
    │   └── levels/             # Per-exercise level progressions (+ shared scaffold)
    ├── masteryEngine.ts        # Pure assessUnlock + deriveHighestUnlocked
    ├── masterySummary.ts       # Aggregate mastery view across all progressions
    ├── progressChart.ts        # Weekly sessions/accuracy chart data
    ├── rustySkills.ts          # Finds exercises not played in 5+ days
    ├── haptics.ts              # Haptic feedback wrappers (success, error, selection)
    ├── sessionCredit.ts        # Which exercise and domain a session counts toward
    ├── dates.ts                # Local-day helpers, the only place dates are formatted
    ├── demoData.ts             # Deterministic seeded snapshot for "Continue as demo"
    └── ...                     # scoring, difficulty engine, analytics, planner
```

## Adding an exercise

Every exercise implements one interface and registers in two places: engine + progression. Everything else (scoring, scheduling, analytics, results, level ladder) picks it up automatically:

```ts
// 1. The engine: generation + correctness.
// src/utils/engines/myExercise.ts
export const myEngine: ExerciseEngine = {
  meta: { type, title, icon, domain, category, interaction },
  // `vector` is optional: read knobs from it when present, else fall back to
  // legacy Difficulty defaults so non-level callers (workouts, mistake-replay)
  // keep working.
  generate, generateOne, parTimeMs, isCorrect, correctAnswerLabel, formatUserAnswer,
};
// then register it in src/utils/engines/index.ts

// 2. The progression: levels + mastery criteria.
// src/utils/engines/levels/myExercise.levels.ts
export const myProgression: LevelProgression = {
  exerciseType: 'my-exercise',
  levels: [/* LevelSpec[]; see memory / stroop / analogies for examples */],
};
// then register it in src/utils/engines/progressions.ts (replacing its scaffold)
```

When you don't (yet) need a hand-authored progression, `makeScaffoldProgression(type)` from [`levels/scaffold.ts`](./src/utils/engines/levels/scaffold.ts) produces a 4-level beginner→hard ladder. Every registered engine has *something* in the registry, so the level ladder UI renders uniformly.

## How Levels & Difficulty Work

Each exercise owns an ordered **LevelProgression**: 7 or 12 levels for the playable exercises. Each level is a `LevelSpec` with two halves:

- **`vector: DifficultyVector`**: generation knobs the engine reads (`itemCount`, `distractorCount`, `hintLevel`, `parTimeMs`, `studyMs`, `timeLimitMs`, `abstraction`, `ruleCount`, `mixDomains`, free-form `custom`).
- **`unlock: UnlockCriteria`**: what the player must demonstrate to open the *next* level (`minSessions`, `minAccuracy`, `minStreak`, `noHintCompletions`, `bossWinsRequired`, `minSpeedRatio`, `minItemsMastered`, with a configurable `windowSize`).

Higher levels add **new mechanics**, not just bigger numbers. Examples:

| Exercise | Level | Mechanics introduced |
|---|---|---|
| Mental Math | L1 → L5 | addition only → subtraction → multiplication → division → two-operator chains |
| Mental Math | L8+ | three-operator chains |
| Times Tables | L1 → L6 | anchor tables first, then 3s and 4s, 6s, 7s and 8s, 9s, then all twelve; the top levels gate on grid cells mastered (`minItemsMastered`) |
| Pattern Finder | L1 → L5 | single small-step rules → alternating and increasing-difference rules → Fibonacci-style patterns with distractors |
| Memory Recall | L4 | reverse-order recall (the studied sequence is flipped) |
| Memory Recall | L5 | abstract colour-coded shapes instead of fruits (harder to subvocalise) |
| Wide Vision | L3 → L6 | the target moves into peripheral vision, then further out, then into clutter |
| Stroop | L4 | mode flip: read the word instead of naming its ink colour |
| Stroop | L5+ | mixed mode: each question randomly asks for the ink or the word |
| Analogies | L1 → L5 | hints on the first levels → harder word pools → near-miss distractors |

The store calls `assessUnlock(progression, currentLevel, history)` after every session. When all unlock criteria are met, `highestUnlocked` bumps and the Results screen surfaces a celebration banner. The Train tab shows the full ladder with per-criterion blocker chips so the player always knows what's missing.

All seven playable exercises ship hand-authored, mechanic-rich progressions: **Mental Math**, **Times Tables**, **Pattern Finder**, **Memory Recall**, **Wide Vision**, **Stroop** and **Analogies**. Retired engines keep theirs (Multiplication, Spelling, Odd One Out, Equation Fix) or a generic **scaffold progression**, so historical sessions still render. See the files in [`src/utils/engines/levels/`](./src/utils/engines/levels/) for templates.

Within a level, difficulty follows the player. Each exercise has a **pitch**: how far its questions are set from the level's own numbers towards the next level's. It moves after every answer to keep accuracy near 85%, and is remembered between sessions. Only the load moves (item count, study and par time); the rules of a level never change part way through. This works the same in a level session, a Mix and the daily Marathon, where each exercise adapts on its own. [`GLOSSARY.md`](./GLOSSARY.md) defines these terms.

A session is 5 to 14 questions depending on the level, 15 on a boss round and 20 in the Marathon.

## Testing

Pure logic is covered by unit tests that need no React Native environment: scoring, difficulty & exercise engines, workout planner, domain trends, analytics & speed-trend helpers, the spelling word bank, the session-log builders, and the data export.

```bash
npm test          # run once
npm run test:watch
```

## License

MIT. See [`LICENSE`](./LICENSE).
