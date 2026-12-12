# Screen-time blocking, daily options, hidden upcoming plan

## Goal

Six requested changes, confirmed by user answers 2026-12-12:

1. Blocking triggered by total phone screen time today, not clock deadline.
2. Robot/mascot removed everywhere.
3. Phone user cannot see upcoming days' projects/skills.
4. Plan maker sets how many options per day; user chooses 1 on phone that day.
5. Badges removed. History removed (UI and stored history entries).
6. Current skill/project removed from phone Plan tab; kept only in Today tab.

## Confirmed decisions

- Screen time: **total time on phone today across apps** counts. Past a set
  limit, apps in existing Blocked apps list lock until today's task is done.
  Screen-time trigger **replaces** deadline trigger for blocking.
- Robot: **remove mascot everywhere** (phone Today, phone Progress, desktop
  onboarding).
- Options: **choose on phone that day**. Plan stores N options/day. On Today,
  user picks 1; picked becomes today's task, others discarded.
- Limit setting: **phone Settings, minutes per day**. Proposed default 120,
  range 5–1440, step 5.

## Current-project findings (verified)

- Blocking already exists natively: `BlockerService` polls foreground package
  every 700ms via `UsageStatsManager` events; `BlockGate.shouldBlock` blocks
  when `deadlinePassed` (default 19:00) and task incomplete;
  `BlockActivity` shows lock screen. JS: `MobileApp` (`blocker.apply`) →
  `src/platform/capacitor.ts` → `BlockerNative` plugin (`setConfig`,
  `startMonitoring`, `getStatus` with `blocked` flag).
- `BlockConfig` (`src/domain/schemas.ts:172`): `enabled`, `deadlineTime`,
  `blockedPackages`. Defaults `src/app/defaults.ts`: enabled, 19:00,
  Instagram + TikTok.
- Plan model: `PlanDay = {date, index, task}` one task/day
  (`schemas.ts:82-87`), generated desktop-side outline→batches
  (`src/ai/generate.ts`, `src/ai/prompts.ts`), `assembleLearningPlan` in
  `src/domain/plan.ts`. Manual paste flow in desktop `PlanScreen.tsx`.
- Sync to phone is **not** QR-capacity-bound: QR carries URL+key only,
  package transfers over local Wi-Fi HTTP (`LinkDesktopScreen.tsx`,
  `src-tauri/src/sync.rs`). N options/day therefore OK size-wise.
- Progress model (`src/domain/xp.ts`, `progressSchema`): `badges: string[]`
  and `history[]` entries. History currently also serves as completion
  record: `isTaskComplete` = taskId present in history (`plan.ts:115-117`),
  duplicate guard in `completeTask`.
- Phone Plan tab (`MobilePlanScreen.tsx`) lists every day title and shows
  `TaskDetails` for selected day, including upcoming and today.
- Today tab leaks future before plan start: `previewTask` block shows first
  day's task before `plan.startDate` (`MobileTodayScreen.tsx:80-115`).
- Mascot usages: `MobileTodayScreen`, `ProgressScreen`,
  desktop `OnboardingWizard` (×2). Component: `src/features/shared/Mascot.tsx`.
- Progress screen sections: Badges, Portfolio (history-derived), History.
- Desktop Learn (`DesktopLearnScreen.tsx`) materializes the single day task
  and signs completion QR for its taskId; phone rejects QR whose taskId ≠
  chosen today's task (`MobileApp.acceptCompletion`).

## Scope

In scope: domain schema changes + migrations, native screen-time gate,
AI generation with options/day, phone Today/Plan/Progress/Settings,
desktop Plan/Learn adjustments, mascot deletion, test updates.

Non-goals: blocking non-listed apps, blocking after task completion,
phone→desktop choice sync (desktop picker must match phone pick manually),
WorkManager/boot restart of blocker service, changing XP/streak values,
changing task deadline display (`deadlineTime` stays as task due/countdown).

## Proposed architecture

### 1. Domain: options per day, lean progress, screen-time config

- `planDaySchema`: canonical `{date, index, tasks: PlannedTask[1..5]}`.
  Accept legacy `{task}` via zod union transform → `tasks: [task]` so stored
  and synced old plans still parse.
- `validateLearningPlan`: consecutive dates (existing), every option's
  `task.date === day.date`, spec-kind match per option (existing helper),
  task ids unique across whole plan.
- Helpers in `plan.ts`:
  - `materializeTask(task, progress, deadlineTime)` (rename/split from
    `materializeDailyTask`).
  - `chosenTaskForDay(day, chosenTaskId)`: chosen option, else sole option,
    else `null` (choice pending).
  - `planDayStatus(day, progress, today)`: done only if chosen/sole task
    completed; today/missed/upcoming as before.
- Phone choice storage: new storage key `todayChoices`
  (`Record<dateISO, taskId>`) in `STORAGE_KEYS`, state only in `MobileApp`.
  Not part of plan payload (desktop plan stays immutable).
- `Progress`: replace `badges` + `history` with `completedTaskIds: string[]`.
  `completeTask` (xp.ts): duplicate guard via `completedTaskIds`, append id,
  keep XP/streak/level math identical, cap list (e.g. no cap needed; ids tiny).
  Delete `BADGES`, `badgeLabel`, `XpHistoryEntry`. `CompletionResult` drops
  `newBadges` (update callers in `plan.ts`).
- `blockConfigSchema`: add `screenTimeLimitMinutes`
  `int().min(5).max(1440).default(120)` (default keeps old stored configs
  parseable). `DEFAULT_CONFIG.screenTimeLimitMinutes = 120`.

### 2. Migrations (`src/app/migrations.ts`, bump `STORAGE_VERSION` 2→3)

- Stored progress: map old `history[].taskId` → `completedTaskIds`, drop
  `badges`/`history`. Run before load (existing `migrateStorage` call site).
- Stored plan: legacy `{task}` parses via schema transform; no rewrite needed
  but tests must cover.
- Stored config: schema default fills limit.

### 3. Native blocker: screen-time gate (Android Java, reuse service)

Files: `android/.../BlockGate.java`, `BlockerPlugin.java`,
`BlockerService.java` (poll loop unchanged in shape), JS bridge
`src/platform/blocker-native.ts`, `src/platform/capacitor.ts`,
`src/platform/types.ts` (`BlockerState`), web-mock fallback unchanged
(deadline-based, web preview only).

- Prefs: store `screenTimeLimitMinutes` from `setConfig`; drop `deadlineTime`
  pref (no longer a blocking input).
- `BlockGate.screenTimeTodayMinutes(ctx)`: `UsageStatsManager.
  queryUsageStats(INTERVAL_BEST, startOfTodayMillis, now)`, sum
  `totalTimeInForeground`, exclude own package `com.skillday.app`.
  Cache result ≥15s in service to avoid querying every 700ms poll.
- `screenTimeLimitPassed`: limit > 0 && todayMinutes >= limit.
- `shouldBlock`: blocked-list check unchanged; replace `deadlinePassed`
  with `screenTimeLimitPassed`.
- `status()`: `blocked` recomputed with new gate; add `screenTimeMinutes`
  and `screenTimeLimitMinutes` to status JSON → TS
  `NativeBlockerStatus` → `BlockerState` → Today screen shows
  "X of Y minutes used today".
- `MobileApp`: re-apply blocker on the existing 30s `now` tick so status and
  native config stay fresh; native service does the real-time enforcement
  regardless of app foregrounding.
- Edge cases: midnight reset is natural (query window starts today);
  multi-window double-count accepted v1; ColorOS may kill foreground
  service — note in Settings permissions panel text if space allows,
  test on device.

### 4. AI generation: options per day

Files: `src/ai/prompts.ts`, `src/ai/generate.ts`,
`src/features/desktop/plan/PlanScreen.tsx`, tests
(`plan.test.ts`, `generate.test.ts`, `qr.test.ts`).

- `optionsPerDay` (1–5, default 1) threaded through
  `generateLearningPlan`, `generatePlanOutline`, `generatePlanBatch`,
  prompt builders, manual outline/batch paste in `PlanScreen`
  (new number input beside Plan length, label "Options per day").
- Outline day gains `options: [{focus, kind, difficulty}]` of length
  `optionsPerDay`; prompt: distinct options/day, vary kind/difficulty/format.
- Batch schema: tasks count = slice days × optionsPerDay, each task's
  date/kind must match its option slot.
- `assembleLearningPlan`: new input shape grouping tasks per day
  (`days: {date, tasks}[]` or flat tasks + optionsPerDay grouping by date);
  update all callers/tests.
- `planMarkdown` export: list all options per day (desktop export only).

### 5. Phone UI

- **Today** (`MobileTodayScreen` + `MobileApp`):
  - If today's day has >1 options and no choice stored: choice UI — one card
    per option (title, kind, difficulty, est. minutes, objectives) with
    "Choose this one" button; tap = choose immediately (persist, no undo v1).
  - If choice made or single option: existing task UI unchanged.
  - Remove robot; header text block only. Blocking banner: "Screen-time
    limit reached — N apps stay blocked until today's task is complete" +
    minutes-used line from blocker status.
  - Remove `previewTask` future leak: before start show only
    "Plan starts {date}" notice, no task details.
- **Plan tab** (`MobilePlanScreen` rewrite): header (plan title, day count,
  range) + rows of date + status chip only. No titles, no selection, no
  `TaskDetails`. Today row hint: "Today's task is on the Today tab".
- **Progress** (`ProgressScreen` rewrite): keep stats header (level/XP/streak,
  XP bar, streak text). Delete Badges, Portfolio, History sections and
  mascot. Tab label stays "Progress".
- **Settings** (`MobileSettingsScreen`): add "Daily screen-time limit"
  number input (minutes) beside deadline; relabel deadline "Task deadline";
  blocked-apps UI unchanged; disconnect confirm text "progress history is
  kept" → "progress is kept".
- Delete `Mascot.tsx` and all imports (`MobileTodayScreen`,
  `ProgressScreen`, `OnboardingWizard` desktop ×2 — remove surrounding
  robot+layout, keep text content).

### 6. Desktop UI

- `PlanScreen`: options-per-day input (above); plan day list shows date +
  option titles per day; option selector row + `TaskDetails` for selected
  option instead of single task.
- `DesktopLearnScreen`: option picker for selected day (>1 options);
  materialize selected option for work/evaluate/sign. Known limitation:
  no phone→desktop choice sync; phone choice must match desktop pick or
  completion QR is rejected with existing mismatch error.

## Risks

- UsageStats `INTERVAL_BEST` buckets can lag ~1 min; acceptance tolerance.
- OnePlus/ColorOS background-kill may stop `BlockerService`; verify on the
  connected device; autostart/battery guidance may be needed later.
- Schema breakage for stored plans/progress → mitigated by legacy transforms
  + migration tests.
- Manual paste flow is the fiddliest part (counts multiply); keep validation
  errors exact as existing style.

## Implementation phases (ordered)

1. Domain + migrations + tests (schemas, xp, plan helpers, storage).
2. Native screen-time gate + JS bridge + Settings limit input.
3. AI generation options/day (prompts, schemas, PlanScreen input, manual flow).
4. Phone UI: Today choice, Plan rewrite, Progress rewrite, robot deletion.
5. Desktop UI: Plan options display, Learn option picker, onboarding robot removal.
6. Verify: `npm test`, `npm run build`, `gradlew assembleDebug`; install on
   device via ADB if user approves at implementation time.

## Acceptance criteria

- With limit 120 and task incomplete: after 120 min total foreground today
  (excl. Skill Day), opening a blocked-list app shows `BlockActivity`;
  opening non-listed app does not. Completing today's task unblocks.
- Today shows minutes used vs limit; banner appears only when blocking.
- No robot visible on any screen (phone + desktop onboarding).
- Phone Plan tab shows no task titles/details for any day; Today shows
  today's task only. Before plan start, Today shows no future task.
- Plan created with optionsPerDay=3: Today on that day shows 3 choices;
  picking one persists across app restart; unpicked options never shown again.
- Progress screen shows stats only; no badges/history/portfolio sections.
- Old stored plan ({task}), progress ({badges,history}), config (no limit)
  load without data loss alerts; XP/streak/completed state preserved.
- `npm test` and `npm run build` pass; debug APK builds.

## Assumptions

- Default limit 120 min; user-adjustable 5–1440 in phone Settings.
- Choice is final (no undo/change) in v1.
- Desktop creator still sees all options (restriction is phone-side only).
- `deadlineTime` remains task due time/countdown, no longer blocks.
