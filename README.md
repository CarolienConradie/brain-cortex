# Brain Cortex

A brain-training mobile app built with Expo / React Native. Train five cognitive domains through short daily exercises, watch your scores climb, and let the adaptive engine keep every session at just the right challenge.

[![CI](https://github.com/CarolienConradie/brain-cortex/actions/workflows/ci.yml/badge.svg)](https://github.com/CarolienConradie/brain-cortex/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-All_rights_reserved-orange.svg)](LICENSE)

## Features

- **7 playable exercises across 5 cognitive domains** — pluggable "exercise engines":
  - ⚡ Speed — Mental Math, Times Tables
  - 🧩 Reasoning — Pattern Finder
  - 🧠 Memory — Memory Recall
  - 🎯 Attention — Wide Vision, Stroop Test
  - 🔤 Language — Analogies
  - Eleven earlier engines (Quick Add, Odd One Out, Equation Fix, Word Match, Spelling and others) were retired as newer exercises superseded them; they stay registered but hidden, so old sessions still render
- **Per-exercise level ladders** — every exercise has its own ordered set of **levels** (`LevelSpec`), each a `DifficultyVector` of generation knobs (item count, distractors, hint level, par and study time, abstraction, extra rules) plus an `UnlockCriteria` (sessions, accuracy, streak, no-hint completions, boss wins, speed, items mastered), with boss rounds flagged on the level itself. Higher levels add new *mechanics*, not just bigger numbers — e.g. memory L4 switches to reverse-order recall, and Stroop L4 switches the question from the ink colour to the word itself
- **Mastery-based unlocking** — the next level opens only when you actually demonstrate it. The level row shows live blocker chips ("2/4 sessions · 84/85% accuracy · streak 0/2") so you always know what's missing
- **Boss rounds** — flagged levels get a gold-tinted intro, a crown chip in the top bar, and `noHintCompletions` / `bossWinsRequired` criteria stand on top of the regular gates
- **Mixed sessions** — each workout rotates through *all* of a domain's games, so you're never doing one type the whole time
- **Speed, not time limits** — there's no countdown; a stopwatch counts up and you earn **speed points** for answering faster (slower never penalises, only earns less)
- **Onboarding baseline + weekly check-in** — a first-run calibration sets your starting point, and a *fixed* weekly benchmark (same tasks, same difficulty) is the clean, comparable measure of whether you're actually getting faster
- **Personalized daily planner** — one balanced set (one exercise per domain), weakness-first and rotated
- **Puzzle of the Day** — a tap-in, timed multi-step reasoning challenge for bonus XP
- **Gamification** — XP, user level, daily streaks with recovery shields, and achievements across three rarities (distinct from the per-exercise level ladders)
- **Progress chart** — weekly sessions, accuracy, and levels-gained plotted over the last 8 weeks
- **Rusty skill nudges** — Home surfaces exercises you haven't played in 5+ days (only if you've already levelled past L1) so hard-won skills don't decay
- **Celebrations & haptics** — level-up confetti on the Results screen, plus haptic feedback on correct/incorrect answers and key interactions (iOS/Android)
- **Mastery summary** — Profile shows an aggregate view of every progression: fraction unlocked, boss sessions, no-hint clears
- **Analytics dashboard** — per-domain scores, 7-day charts, accuracy/score trends, and a **Speed Trend** (recent answer speed vs your first sessions)
- **Habit features** — a training-streak calendar, share cards, and a smart daily reminder
- **Cloud sync** — progress backs up to Firestore and restores on reinstall / new device (local-first; works offline; accounts isolated on sign-out)
- **Research mode (opt-in)** — anonymised per-session data collection to Firestore + in-app CSV/JSON export, feeding the [`/analysis`](./analysis) data-science pipeline
- **Runs on iOS, Android, and Web** (Expo + react-native-web)
- **Demo mode** — a *Continue as demo* button on the Welcome screen routes past Firebase and seeds a deterministic progress snapshot (Lv 3, 5-day streak, Times Tables at L4, Memory Recall at L3, Wide Vision at L2) so you can show the system off in one tap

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

> Cloud sync is **optional** — the app is local-first and works fully offline. If Firestore isn't enabled, progress simply stays on-device.

### Run (Expo Go)

```bash
npx expo start
```

Scan the QR code with Expo Go, or press `i` / `a` for a simulator. Quickest, but it's tethered to the dev server and some native features (notifications) are limited.

### Run standalone on a physical device

These commands need **Node 22** (Node 16 throws `ReadableStream` errors). With nvm, `nvm install && nvm use` reads the version from `.nvmrc`.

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
    ├── engines/
    │   ├── *.ts                # One ExerciseEngine per exercise type
    │   ├── levelSpec.ts        # DifficultyVector / UnlockCriteria / LevelSpec schema
    │   ├── progressions.ts     # Per-type progression registry
    │   └── levels/             # Per-exercise level progressions (+ shared scaffold)
    ├── masteryEngine.ts        # Pure assessUnlock + deriveHighestUnlocked
    ├── masterySummary.ts       # Aggregate mastery view across all progressions
    ├── closestToUnlock.ts      # Cross-progression scan for the Home prompt
    ├── progressChart.ts        # Weekly sessions/accuracy/levels-gained chart data
    ├── rustySkills.ts          # Finds exercises not played in 5+ days
    ├── haptics.ts              # Haptic feedback wrappers (success, error, selection)
    ├── demoData.ts             # Deterministic seeded snapshot for "Continue as demo"
    └── ...                     # scoring, difficulty engine, analytics, planner
```

## Adding an exercise

Every exercise implements one interface and registers in two places — engine + progression. Everything else (scoring, scheduling, analytics, results, level ladder) picks it up automatically:

```ts
// 1. The engine — generation + correctness.
// src/utils/engines/myExercise.ts
export const myEngine: ExerciseEngine = {
  meta: { type, title, icon, domain, category, interaction },
  // `vector` is optional — read knobs from it when present, else fall back to
  // legacy Difficulty defaults so non-level callers (workouts, mistake-replay)
  // keep working.
  generate, generateOne, parTimeMs, isCorrect, correctAnswerLabel, formatUserAnswer,
};
// then register it in src/utils/engines/index.ts

// 2. The progression — levels + mastery criteria.
// src/utils/engines/levels/myExercise.levels.ts
export const myProgression: LevelProgression = {
  exerciseType: 'my-exercise',
  levels: [/* LevelSpec[] — see multiplication / memory / spelling for examples */],
};
// then register it in src/utils/engines/progressions.ts (replacing its scaffold)
```

When you don't (yet) need a hand-authored progression, `makeScaffoldProgression(type)` from [`levels/scaffold.ts`](./src/utils/engines/levels/scaffold.ts) produces a 4-level beginner→hard ladder — every registered engine has *something* in the registry, so the level ladder UI renders uniformly.

## How Levels & Difficulty Work

Each exercise owns an ordered **LevelProgression** of 4–7 levels. Each level is a `LevelSpec` with two halves:

- **`vector: DifficultyVector`** — generation knobs the engine reads (`itemCount`, `distractorCount`, `hintLevel`, `parTimeMs`, `studyMs`, `abstraction`, `ruleCount`, free-form `custom`).
- **`unlock: UnlockCriteria`** — what the player must demonstrate to open the *next* level (`minSessions`, `minAccuracy`, `minStreak`, `noHintCompletions`, `bossWinsRequired`, `minSpeedRatio`, with a configurable `windowSize`).

Higher levels add **new mechanics**, not just bigger numbers. Examples:

| Exercise | Level | Mechanics introduced |
|---|---|---|
| Multiplication | L3 → L5 | tighter par → wider operand range → boss "Lightning Round" |
| Memory Recall | L4 | reverse-order recall (the studied sequence is flipped) |
| Memory Recall | L5 | abstract symbols (shapes instead of fruits — harder to subvocalise) |
| Spelling | L3 | hint hidden behind on-demand button; `noHintCompletions` gates progress |
| Spelling | L5–L6 | hint dropped entirely; boss tightens par to 8s |
| Pattern Finder | L3 → L5 | multi-rule patterns → abstract shapes → boss with tight par |
| Stroop | L4 | mode flip — name the ink color instead of reading the word |
| Odd One Out | L3 → L5 | more distractors → abstract category reasoning → boss round |
| Equation Fix | L3 → L5 | multi-operator equations → larger numbers → boss with speed gate |
| Analogies | L3 → L5 | abstract relationships → near-miss distractors → boss round |

The store calls `assessUnlock(progression, currentLevel, history)` after every session. When all unlock criteria are met, `highestUnlocked` bumps and the Results screen surfaces a celebration banner. The Train tab shows the full ladder with per-criterion blocker chips so the player always knows what's missing.

Eight exercises now ship hand-authored, mechanic-rich progressions: **Multiplication**, **Memory**, **Spelling**, **Pattern Finder**, **Stroop**, **Odd One Out**, **Equation Fix**, and **Analogies**. The remaining seven (addition, number memory, word list, focus count, odd symbol, word match, sentence fix) use a **scaffold progression** that mirrors the old beginner→hard ladder. Adding a richer progression is the per-engine upgrade path — see the files in [`src/utils/engines/levels/`](./src/utils/engines/levels/) for templates.

A separate **within-session CAT step** still nudges difficulty up/down in real time for non-level-driven sessions (workouts, mistake-replay). Level-driven sessions intentionally hold the chosen bar for the whole 10 questions so the player can prove mastery cleanly.

## Testing

Pure logic is covered by unit tests — no React Native env needed: scoring, difficulty & exercise engines, workout planner, insights/coach engine, analytics & speed-trend helpers, the spelling word bank, the session-log builders, and the data export.

```bash
npm test          # run once
npm run test:watch
```

## License

All rights reserved — provided for viewing purposes only. See [`LICENSE`](./LICENSE).
