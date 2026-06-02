# 🧠 Brain Cortex

A brain-training mobile app built with Expo / React Native. Sharpen your mental agility through timed arithmetic exercises, track your progress over time, and let the adaptive difficulty engine keep the challenge just right.

## Features

- **Timed Exercises** — multiplication drills with difficulty-scaled time limits and per-question scoring
- **Daily Workouts** — a fresh set of 3–5 exercises generated each day (seeded, so consistent per date)
- **Adaptive Difficulty** — an engine that watches your accuracy, speed, and consistency, then adjusts your workout bias (easy / medium / hard) automatically
- **Gamification** — XP, levels, daily streaks with recovery shields, and 12 achievements across three rarities
- **Analytics Dashboard** — 7-day bar charts, accuracy/score trend lines, response-time tracking, category breakdown, week-over-week deltas, and smart insights
- **Profile & Achievements** — full achievement grid, all-time bests, brain score, and level progress

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | [Expo](https://expo.dev) SDK 54 / React Native 0.81 |
| Language | TypeScript |
| State | [Zustand](https://github.com/pmndrs/zustand) v5 + AsyncStorage persistence |
| Auth | Firebase Auth (email/password) via Firebase JS SDK 10 |
| Charts | [victory-native](https://formidable.com/open-source/victory/docs/native/) v36 + react-native-svg |
| Navigation | React Navigation v7 (native stack + bottom tabs) |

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

### Run

```bash
npx expo start
```

Scan the QR code with Expo Go, or press `i` / `a` for a simulator.

## Project Structure

```
src/
├── components/       # Shared UI components (Card, ProgressBar, PrimaryButton …)
├── constants/        # Theme tokens (colors, spacing, typography)
├── navigation/       # Stack + tab navigators
├── screens/          # Screen components
│   └── exercises/    # Game screen, exercise list, results
├── services/         # Firebase auth service
├── store/            # Zustand stores (auth, progress, workout)
├── types/            # Shared TypeScript types
└── utils/            # Pure helpers (scoring, difficulty engine, analytics, scheduler)
```

## How Adaptive Difficulty Works

After each session the engine computes a **readiness score** (accuracy 50% · speed 30% · consistency 20%) and compares it against promotion / demotion thresholds:

| Signal | Promote | Demote |
|---|---|---|
| Accuracy | ≥ 85% | < 58% (or < 68% + slow) |
| Readiness score | ≥ 0.72 | — |
| Min sessions | 3 | 2 |

The recommended difficulty surfaces on the Train screen as a readiness progress bar and a highlighted button, and a notification card appears on the Results screen whenever your level changes.

## License

MIT
