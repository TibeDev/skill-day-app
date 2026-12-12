<p align="center">
  <img src="docs/icon.png" width="96" height="96" alt="Skill Day app icon">
</p>

<h1 align="center">Skill Day</h1>

<p align="center">
  A daily learning habit, with your distracting apps as the reward.
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#how-it-was-made">How it was made</a>
</p>

Skill Day is an Android app that gives you one short learning task each day. Pick a task, finish it, and the apps you chose unlock. Miss the deadline and those apps stay paused until the task is done.

It is a small, local-first app: no account, no server, and no analytics.

## Screenshots

| Today | Plan | Progress |
| --- | --- | --- |
| <img src="docs/screenshots/today.png" width="240" alt="Today screen with task choices and screen time"> | <img src="docs/screenshots/plan.png" width="240" alt="Plan screen with daily tasks"> | <img src="docs/screenshots/progress.png" width="240" alt="Progress screen with level, XP, and streak"> |

## What it does

- **One clear daily action.** Each day has one to five task options. Pick one and mark it complete.
- **Screen-time blocking.** On Android, Skill Day tracks app use and pauses the apps you selected until today's task is done.
- **A plan you can shape.** Set the start date, number of days, daily minutes, and how many task options you want.
- **Progress that is easy to read.** XP, levels, a day streak, and completed tasks, all stored on the phone.
- **A short setup survey.** Tell the app what you want to learn and how you like to learn. You can edit the plan later.
- **Plain-language UI.** Large touch targets, visible labels, safe-area spacing, and simple screens.

## Status

This is an early, experimental build. The Android blocker is a debug APK, not a Play Store release. App blocking needs usage access, overlay permission, and a foreground service. It blocks apps you add in Settings, not browser tabs.

## Stack

- React 19 and TypeScript
- Vite 8
- Tailwind CSS v4
- Capacitor 9 for Android
- Vitest for tests
- Android native code for screen-time tracking and app blocking

## Run it

### Web preview

```bash
npm install
npm run dev
```

The web build is useful for UI work. Native app blocking only works in the Android build.

### Android

Requirements: Node.js, JDK 21, Android SDK, and a connected Android device or emulator.

```bash
npm install
npm run build
npx cap sync android
cd android
./gradlew installDebug
```

Or build the APK without installing:

```bash
./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

### Tests and type check

```bash
npm test
npm run build
```

## Project layout

```text
src/app/           Mobile shell, tab navigation, app state
src/features/      Today, plan, progress, settings, onboarding
src/domain/        Plan rules, deadlines, XP, schemas
src/platform/      Capacitor and native bridge adapters
src/features/shared/  Shared UI components
src/index.css      Design tokens and global styles
android/           Android shell and native screen-time blocker
docs/              Screenshots and app icon
```

## Privacy

Your plan, progress, name, and blocked-app list stay on your device. The app has no account system, no backend, and no analytics. The Android blocker reads local app-usage data only to enforce your daily limit.

## How it was made

**This app is vibecoded.** It was designed and built quickly with AI coding agents, then reviewed and refined by hand. That means it moves fast and stays small, but expect rough edges and opinionated choices.

The mobile UX was reviewed against touch-target, contrast, navigation, onboarding, and accessibility guidance. The source and screenshots are public so the result can be inspected and improved.
