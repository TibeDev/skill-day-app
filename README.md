<p align="center">
  <img src="docs/icon.png" width="96" height="96" alt="Skill Day app icon">
</p>

<h1 align="center">Skill Day</h1>

<p align="center">
  Build a skill, one lesson at a time.
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#how-it-was-made">How it was made</a>
</p>

Skill Day is an Android app for learning at your own pace. Create or import a plan, finish one lesson when you have time, and keep moving. No dates, no missed tasks, no pressure.

It is a small, local-first app: no account, no server, and no analytics.

## Screenshots

| Today | Plan | Skills | Progress |
| --- | --- | --- | --- |
| <img src="docs/screenshots/today.png" width="220" alt="Today screen with the current lesson and task options"> | <img src="docs/screenshots/plan.png" width="220" alt="Plan screen with lessons, skills, and progress"> | <img src="docs/screenshots/skills.png" width="220" alt="Skills screen with saved reusable skills"> | <img src="docs/screenshots/progress.png" width="220" alt="Progress screen with level, XP, and lessons done"> |

## What it does

- **Self-paced lessons.** Plans have 1 to 31 ordered lessons. Finish one option to unlock the next lesson immediately. Do several in one day if you want.
- **One skill and topic per lesson.** Options share the same skill, topic, and goal. They differ in what you do, not in difficulty.
- **Milestone projects.** Every seventh lesson is a larger project. Finish it at your own pace, with no lesson time limit.
- **A plan that fits your time.** Choose a minutes-per-lesson range. Normal tasks fit inside it.
- **Create, edit, or import.** Build a plan from a survey, edit the current plan, or paste an existing plan from the clipboard.
- **Saved skills.** Reuse skills across plans. Edit a saved skill directly or while adding it to a new plan.
- **Progress that is easy to read.** XP, levels, and lessons done, all stored on the phone.
- **Plain-language UI.** Large touch targets, visible labels, safe-area spacing, and simple screens.

## Status

This is an early, experimental build. The Android app is distributed as a debug APK, not a Play Store release. There is no app blocking or screen-time enforcement: the plan is designed to be skipped without losing work.

Release APKs are signed with the GitHub Actions runner's debug keystore. If you installed a locally built debug APK, uninstall it before installing a release APK, or keep using locally built APKs.

## Stack

- React 19 and TypeScript
- Vite 8
- Tailwind CSS v4
- Capacitor 9 for Android
- Vitest for tests

## Run it

### Web preview

```bash
npm install
npm run dev
```

The web build is useful for UI work. The Android build is the main target.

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
src/features/      Today, plan, skills, progress, settings, onboarding
src/domain/        Plan rules, XP, skills, drafts, schemas
src/platform/      Capacitor and web storage/clipboard adapters
src/features/shared/  Shared UI components
src/index.css      Design tokens and global styles
android/           Android shell
docs/              Screenshots and app icon
```

## Privacy

Your plan, progress, name, saved skills, and imported plan stay on your device. The app has no account system, no backend, and no analytics.

## How it was made

**This app is vibecoded.** Built fast with AI coding agents, then cleaned up by hand. It is small and experimental, so expect rough edges.
