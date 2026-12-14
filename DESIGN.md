# Brain Cortex: design direction

Brain Cortex is a short daily training habit, opened from a phone's home screen, usually once a day and often in the evening. The design should feel calm and encouraging. It shows you a clear score and your next step, and never pressures you.

Dial: ENERGY 2 / RHYTHM 2 / MOTION 1

- **ENERGY 2**: it should feel friendly and a bit playful (emoji domain icons, a coloured workout banner), not like a clinical dashboard.
- **RHYTHM 2**: screens share one card pattern so a daily visit feels familiar. Home and Results break it once each with a full-colour banner.
- **MOTION 1**: movement only confirms an action or shows reading order. All motion stops under Reduce Motion (`src/utils/motion.ts`).

> Owner to confirm: the reasons below describe the choices already in the app. Replace any line that doesn't match your intent.

## Colour

All tokens are in `src/constants/theme.ts`, with a light and a dark palette.

| Token | Light | Why |
|---|---|---|
| `primary` | `#5A51F0` | The brand violet from the app icon. Darkened from `#6C63FF` so white button labels reach 5.4:1. |
| `accent` | `#43C6AC` | Teal for secondary charts and study timers. It's a fill only, never text. |
| `success` / `warning` / `error` | bright iOS-style hues | Instant right/wrong feedback during a game. They're for fills, bars and dots only. |
| `*Text` tokens | darker shades | The words in those colours. Every one reaches 4.5:1 on `background`, `surface` and `surfaceAlt`. |
| `*Strong` tokens | dark shades | Fills that carry white text (danger buttons, the boss round screen). |
| Domain hues (`constants/domains.ts`) | five hues | Each skill gets its own colour so bars and chips can be told apart at a glance. Words use `DomainText`. |

Rule: a bright colour never carries text. If you need it as words, use its `*Text` token.

## Dark mode

There are three choices: match the phone, light, or dark (Profile, Appearance). Styles are built once when the app loads, so changing the setting reloads the app (`src/Bootstrap.tsx`). Dark mode exists because people open the app and get its reminder in the evening.

## Type

The system font (SF Pro on iOS, Roboto on Android, the OS UI font on the web). It's the fastest to read during a timed game, and it renders `×`, `÷` and `−` cleanly. The display size (38) is reserved for the main number on a screen.

## Icons

Emoji, not an icon library. They're warm, they work everywhere, and each one names what it stands for:

- ⚡ Speed: speed of processing.
- 🧠 Memory.
- 🎯 Attention: hitting a target.
- 🧩 Reasoning: fitting pieces together.
- 🔤 Language.

Achievement icons say what was earned (🗓️ a week of days, 🌙 a month, 💯 a perfect session). Avoid generic "magic" glyphs (✨ 🔮 💎).

## Motion

- Screen entrance: a short fade-and-rise on Home, Login and Profile. It shows the order the screen reads in.
- Answer feedback: a flash and a haptic, so you know the tap registered.
- The Marathon card pulses three times, then stops.
- Nothing loops forever. Under Reduce Motion, everything jumps straight to its end state.
