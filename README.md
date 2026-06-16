# 🧠 Brain Cortex

A brain-training mobile app built with Expo / React Native. Train five cognitive domains through short daily exercises, watch your scores climb, and let the adaptive engine keep every session at just the right challenge.

## Features

- **11 exercises across 5 cognitive domains** — 2+ games each, all pluggable "exercise engines":
  - ⚡ Speed — Times Tables, Quick Add
  - 🧩 Reasoning — Pattern Finder, Odd One Out, Equation Fix
  - 🧠 Memory — Memory Recall, Number Recall
  - 🎯 Attention — Focus Count, Odd Symbol
  - 🔤 Language — Word Match, Spelling (spot the correctly-spelled word)
- **Mixed sessions** — each workout rotates through *all* of a domain's games, so you're never doing one type the whole time
- **Speed, not time limits** — there's no countdown; a stopwatch counts up and you earn **speed points** for answering faster (slower never penalises, only earns less)
- **Onboarding baseline + weekly check-in** — a first-run calibration sets your starting point, and a *fixed* weekly benchmark (same tasks, same difficulty) is the clean, comparable measure of whether you're actually getting faster
- **Two layers of adaptive difficulty** — a **beginner → easy → medium → hard** ladder that adjusts *between* sessions (per domain) and *within* a session in real time (CAT)
- **Personalized daily planner** — one balanced set (one exercise per domain), weakness-first and rotated
- **Puzzle of the Day** — a tap-in, timed multi-step reasoning challenge for bonus XP
- **Gamification** — XP, levels, daily streaks with recovery shields, and achievements across three rarities
- **Brain Coach (on-device)** — weakness detection, per-domain trend forecasts, and a ranked coaching feed
- **Analytics dashboard** — per-domain scores, 7-day charts, accuracy/score trends, and a **Speed Trend** (recent answer speed vs your first sessions)
- **Habit features** — a training-streak calendar, share cards, and a smart daily reminder
- **Cloud sync** — progress backs up to Firestore and restores on reinstall / new device (local-first; works offline; accounts isolated on sign-out)
- **Research mode (opt-in)** — anonymised per-session data collection to Firestore + in-app CSV/JSON export, feeding the [`/analysis`](./analysis) data-science pipeline
- **Runs on iOS, Android, and Web** (Expo + react-native-web)

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | [Expo](https://expo.dev) SDK 54 / React Native 0.81 |
| Language | TypeScript |
| State | [Zustand](https://github.com/pmndrs/zustand) v5 + AsyncStorage persistence |
| Auth | Firebase Auth (email/password + Google) via Firebase JS SDK 10 |
| Cloud | Firestore — progress sync + opt-in research session log |
| Charts | [victory-native](https://formidable.com/open-source/victory/docs/native/) v36 + react-native-svg |
| Navigation | React Navigation v7 (native stack + bottom tabs) |
| Web | react-native-web (shareable PWA build) |

## Getting Started

### Prerequisites

- Node 18+
- [Expo Go](https://expo.dev/go) on your phone **or** an iOS/Android simulator

### Install

```bash
git clone https://github.com/YOUR_USERNAME/brain-cortex-app.git
cd brain-cortex-app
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

> Cloud sync is **optional** — the app is local-first and works fully offline. If Firestore isn't enabled, progress simply stays on-device.

### Run (Expo Go)

```bash
npx expo start
```

Scan the QR code with Expo Go, or press `i` / `a` for a simulator. Quickest, but it's tethered to the dev server and some native features (notifications) are limited.

### Run standalone on a physical device

These commands need **Node 18+** (Node 16 throws `ReadableStream` errors). Use nvm: `nvm install 20 && nvm use 20`.

**iPhone — free, via Xcode (your own device, ~7-day expiry):**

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

> Apple requires a **paid Developer account ($99/yr)** to install on a device via EAS cloud / TestFlight — the local Xcode build above is the free alternative.

**TestFlight / store builds (paid Apple account):** profiles are configured in [`eas.json`](./eas.json).

```bash
npm i -g eas-cli && eas login
eas build -p ios --profile production   # or: -p android --profile preview  (free APK)
eas submit -p ios
```

> **Android** is free end-to-end: `eas build -p android --profile preview` produces an installable APK — no store, no Apple fees.

The generated `ios/` and `android/` folders (from `expo run` / `prebuild`) are gitignored — don't commit them.

## Project Structure

```
src/
├── components/       # Shared UI components (Card, ProgressBar, PrimaryButton …)
├── constants/        # Theme tokens (colors, spacing, typography)
├── navigation/       # Stack + tab navigators
├── screens/          # Screen components
│   └── exercises/    # Game screen, exercise list, results
├── services/         # Firebase auth, Firestore sync + session upload
├── store/            # Zustand stores (auth, progress, workout, settings, eventLog)
├── types/            # Shared TypeScript types
└── utils/
    ├── engines/      # One ExerciseEngine per exercise type (+ registry)
    └── ...           # scoring, difficulty engine, analytics, planner
```

## Adding an exercise

Every exercise implements one interface and registers in one place — everything else (scoring, scheduling, analytics, results) picks it up automatically:

```ts
// src/utils/engines/myExercise.ts
export const myEngine: ExerciseEngine = {
  meta: { type, title, icon, domain, category, interaction },
  generate, generateOne, parTimeMs, isCorrect, correctAnswerLabel, formatUserAnswer,
};
// then register it in src/utils/engines/index.ts
```

## How Adaptive Difficulty Works

Difficulty runs on a **beginner → easy → medium → hard** ladder and adapts on two timescales:

- **Between sessions (per domain):** after each session a **readiness score** (accuracy 50% · speed 30% · consistency 20%) is compared against promotion/demotion thresholds (promote ≥ 85% accuracy & ≥ 0.72 readiness; demote < 58% accuracy). Progressing out of *beginner* needs only 2 sessions for fast early momentum.
- **Within a session (real time):** a computerised-adaptive step watches your last 3 answers — 3/3 correct steps the difficulty up, ≤ 1/3 steps it down — so the challenge tracks your skill mid-workout.

The recommended starting difficulty surfaces on the Train screen (readiness bar + highlighted button), and changes are announced in-game and on the Results screen.

## Testing

Pure logic is covered by unit tests — no React Native env needed: scoring, difficulty & exercise engines, workout planner, insights/coach engine, analytics & speed-trend helpers, the spelling word bank, the session-log builders, and the data export.

```bash
npm test          # run once
npm run test:watch
```

## License

MIT
