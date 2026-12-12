# Desktop/Mobile Split — Implementation Plan

Grounding: `PRODUCT.md`, `plans/skill-day-app.md`, current Phase 0–6 code on `task/skill-day-app-mvp`.

## 1. Goal and user-visible behavior

The product becomes two distinct apps that share one codebase and one domain model.

**Desktop (Tauri, first-run setup and proofing)**
1. First run opens a guided survey, not a dashboard.
2. Survey answers become a detailed learner profile and editable agent brief.
3. User chooses an AI route: API key, local CLI agent, or free AI chat by manual copy/paste.
4. User chooses a start date and plan length from 1 to 31 days.
5. AI generates one primary learning item per day: quick task, project, or exam.
6. The plan is saved locally and exported as a document.
7. Desktop starts a one-time local Wi-Fi sync server and shows one QR code.
8. Later, desktop is used only to open a plan day, use the coach, submit a project, take an exam, and create a signed completion QR.

**Phone (Capacitor, dashboard and tracking only)**
1. First run shows only “Link desktop”.
2. Phone scans the sync QR, joins the same Wi-Fi, fetches profile and plan, verifies the desktop signature, and stores both.
3. Phone shows Today, Plan, Progress, and Settings.
4. Quick tasks can be marked complete on the phone.
5. Project and exam tasks cannot complete on the phone. They wait for a signed completion QR created on desktop after evaluation.
6. Completion updates XP, streak, badges, history, and lifts blocking.

The phone never generates a profile, plan, task, AI response, or evaluation.

## 2. Scope and non-goals

In scope:
- Desktop-first onboarding survey and agent brief.
- Desktop/mobile-specific shells, navigation, and settings.
- 1–31 day learning plan with one item per calendar day.
- AI plan generation in batches with schema validation and repair.
- Manual free-AI fallback for plan generation.
- Local Wi-Fi profile/plan sync with a one-use token, QR link, and Ed25519-signed package.
- Plan document export.
- Desktop coach, project submission, exam runner, evaluation, and signed completion QR.
- Phone daily completion, progress, plan view, blocking, and QR completion.
- Migration from current local storage without deleting progress.
- Tests and build verification.

Out of scope:
- Cloud accounts, hosted backend, cloud sync.
- iOS.
- Phone-side AI, task generation, profile editing, or plan editing.
- Browser automation of free AI chat sites.
- Multiple learners per install.
- Editing a plan day manually. Regenerate or edit the agent brief and regenerate.
- New mascot art direction or final visual design pass.

## 3. Current-project findings

- `src/App.tsx` is one shared shell with Today, Learn, Progress, Settings, Pair on every platform.
- `src/domain/schemas.ts` has one `UserProfile`, one `DailyTask`, and no multi-day plan.
- `src/ai/` already supports OpenAI-compatible API, local CLI, manual paste, Zod validation, and one repair retry.
- `src/platform/` already splits Tauri, Capacitor, and web.
- `src/domain/qr.ts` already has pairing, task, and signed completion payloads; completion uses Ed25519, 10-minute expiry, and nonce replay protection.
- Android blocking already works with a native service, but the app currently passes `taskDate=""` when no task exists. Do not start monitoring when there is no active task.
- `Pairing.publicKeyPem` actually stores a raw base64url Ed25519 key. Rename it to `publicKey` with a migration.
- Current stores are unversioned. Add a storage version and migrate old keys.
- Working tree has an uncommitted safe-area fix. Commit or drop it before starting this plan so the feature branch starts clean.
- Current profile, task, progress, evaluations, pairing, nonces, AI settings, and device ID are separate keys. The split must keep mobile progress compatible.

## 4. Architecture

Keep one Vite/React build and choose the shell at runtime.

```
src/
  App.tsx                    picks shell by platform
  app/
    DesktopApp.tsx           desktop tabs and persistence
    MobileApp.tsx            phone tabs and persistence
    WebPreview.tsx           browser preview: desktop by default, ?role=mobile
    storageKeys.ts           v2 keys and migration
  domain/
    schemas.ts               profile, plan, task, progress, evaluation
    plan.ts                  plan validation, date helpers, task materialization
    qr.ts                    sync/complete payloads and verification
    xp.ts                    unchanged XP/streak/badges
    deadline.ts              unchanged deadline gate
  ai/
    prompts.ts               survey brief, plan outline, plan batch prompts
    generate.ts              plan outline, plan batches, task repair, evaluation
  platform/
    sync-tauri.ts            local server commands
    qr-tauri.ts               identity/sign wrappers
  features/
    desktop/onboarding/      survey wizard, agent brief, AI route
    desktop/plan/            plan list, generate, export
    desktop/learn/           coach, project submit, exam, result QR
    desktop/link/            local sync QR and status
    mobile/link/             scan sync QR, fetch, verify, store
    mobile/today/            daily task, quick completion, proof QR
    mobile/plan/             full plan and statuses
    mobile/progress/         reuse existing progress screen
    mobile/settings/         deadline, blocklist, permissions, re-link
```

No router dependency. Keep state-based tabs and existing Tailwind conventions.

Desktop and mobile share domain, AI, platform, QR, XP, deadline, mascot, and card styling. They do not share tab lists, screen components that assume both roles, or settings panels that expose the wrong capabilities.

## 5. Data model

### 5.1 Learner profile

Replace the current minimal profile with a survey-backed profile. Preserve the old fields so existing progress and UI keep working.

```ts
SurveyAnswer { id, question, answer }

LearnerProfile {
  id, displayName,
  goals[], interests[], targetSkills[],
  currentLevel, dailyMinutes,
  preferredFormats: ("video"|"article"|"project"|"exam"|"practice")[],
  constraints, motivation,
  surveyResponses: SurveyAnswer[],
  agentBrief,
  onboardingCompletedAt,
  createdAt, updatedAt
}
```

Rules:
- `agentBrief` is the detailed natural-language description generated from the survey. It is editable before plan generation.
- `surveyResponses` preserve the raw answers so a future prompt change does not lose information.
- `onboardingCompletedAt` is set only after the user reviews and saves the profile.
- A legacy profile lacking new fields normalizes to empty arrays/strings and keeps its old data.
- Browser preview may use the same profile store.

### 5.2 Learning plan

Add a plan layer above tasks.

```ts
PlannedTask = DailyTask without deadlineISO, status, evaluationId

PlanDay {
  date: "YYYY-MM-DD",
  index: number,
  task: PlannedTask
}

LearningPlan {
  id, version: 1,
  title,
  createdAt,
  startDate: "YYYY-MM-DD",
  days: PlanDay[],              // 1..31, consecutive local dates
  profileId,
  generatedBy: "api"|"cli"|"manual",
  sourceProfileUpdatedAt
}
```

Rules:
- Exactly one primary item per day.
- `days.length` is the selected 1–31 range.
- Dates must be consecutive and start at `startDate`.
- Task IDs are generated once and remain stable when the plan is edited only by regeneration.
- The plan is the phone’s source of truth for tasks.
- Mobile materializes `DailyTask` from a `PlanDay` by adding the current deadline and a status derived from progress.
- `requiresDesktopProof` is derived, not stored: `task.kind !== "quick"`.

### 5.3 Progress and completion

Keep `Progress` and XP rules unchanged.

Add optional completion fields:

```ts
CompletePayload {
  type: "complete",
  taskId, date, nonce, exp,
  score?: number,
  scoreMax?: number
}
```

Rules:
- Quick task: phone marks complete locally with `completeTask`, idempotent by `taskId`.
- Project/exam: phone accepts only a valid signed completion QR. The optional score feeds the `exam-ace` badge.
- Desktop never awards authoritative XP. It may show local verification state, but phone progress is authoritative.
- Completion QR generation uses the existing desktop key. Scanning is single-use by nonce.
- If the phone has no matching plan day, reject the QR.

### 5.4 Sync package

```ts
SyncPackage {
  version: 1,
  profile: LearnerProfile,
  plan: LearningPlan,
  issuedAt: number
}
```

The package is signed by the desktop key. The QR holds only link data.

### 5.5 Storage keys

Use `schemaVersion: "2"` and namespaced keys:

Desktop:
- `settings.ai`
- `profile`
- `plan`
- `evaluations`
- `device.id`

Mobile:
- `profile` (read-only copy from desktop)
- `plan`
- `progress`
- `settings.blockConfig`
- `pairing`
- `completion.nonces`
- `device.id`

Migration:
- Keep old `progress`, `settings.blockConfig`, `device.id`, and `settings.ai`.
- Map old `profile` to a `LearnerProfile` with empty survey fields and `onboardingCompletedAt` unset.
- Map old `pairing.publicKeyPem` to `pairing.publicKey`.
- Ignore the old single `today.task`; the phone waits for a plan sync.
- Do not delete legacy keys during the first migration. Cleanup can happen after one successful launch.

## 6. Desktop onboarding

Eight-step wizard, one question group per screen, progress indicator, back/next, no AI required to finish:

1. Welcome and display name.
2. Goals: guided chips plus free text.
3. Interests: guided chips plus free text.
4. Target skills and current level per skill area.
5. Time: daily minutes and plan length 1–31.
6. Preferred formats: video, article, project, exam, practice.
7. Constraints and motivation: budget, devices, schedule, why now, what has failed before.
8. Review: editable agent brief and structured fields.

`agentBrief` generation:
- Build a deterministic draft from survey answers first, so the user can continue without AI.
- If a provider is configured, offer “Improve with AI”. The AI returns a concise but detailed brief, still editable.
- Save requires a non-empty brief and the structured fields.

After saving, show “Choose how to use AI”:
- API key (BYOK, existing keychain path).
- Local CLI agent (existing `opencode run` path).
- Free AI chat: manual copy/paste (existing manual adapter).
- Skip for now: generation is disabled until a provider is chosen; survey and profile still work.

No desktop dashboard or Today screen is shown before onboarding completes.

## 7. Desktop plan generation

### 7.1 Flow

1. User opens Plan and chooses start date and length (default today, 7 days, max 31).
2. App builds a plan outline from profile and agent brief:
   - plan title
   - one focus per day
   - intended kind (quick/project/exam)
   - difficulty
3. App generates full tasks in batches of 7 days.
4. Each batch is validated and repaired once if needed.
5. Plan is assembled, validated for consecutive dates and day count, then saved.
6. User reviews the plan, can regenerate, export, or link the phone.

Batch generation is required. One 31-day JSON response is too likely to truncate.

### 7.2 AI contract

Add to `src/ai/prompts.ts`:
- `buildAgentBriefPrompt(profile)`
- `buildPlanOutlinePrompt({ profile, startDate, days })`
- `buildPlanBatchPrompt({ profile, outlineSlice, startDate })`

Add to `src/ai/generate.ts`:
- `generatePlanOutline(provider, input)`
- `generatePlanBatch(provider, input)`
- `generateLearningPlan(provider, input, onProgress)`
- `parsePlanOutline(text)`
- `parsePlanBatch(text)`
- `parseFullPlan(text)` for manual whole-plan paste

Outline schema:

```ts
PlanOutline {
  title: string,
  days: {
    index, date, focus,
    kind: "quick"|"project"|"exam",
    difficulty: "easy"|"medium"|"hard"
  }[]
}
```

Batch schema returns `PlannedTask[]` with the same field set as `DailyTask` minus runtime fields. Reuse the current kind/spec refinement.

Prompt rules:
- One item per day.
- Progressive difficulty across the plan.
- Mix quick practice with projects and exams.
- Each project has objectively checkable requirements and rubric.
- Each exam has answer keys and passing score.
- No duplicate topics.
- Respect daily minutes and preferred formats.
- Return JSON only.

Manual fallback:
- Show the batch prompt for copying.
- Accept pasted JSON for that batch.
- Validate and repair locally by showing the specific error.
- Manual plan generation is available on desktop only.

### 7.3 Plan document

Add “Export plan”:
- Markdown document with profile summary, agent brief, dates, task details, requirements, and resources.
- JSON `SyncPackage` as a backup/import document.
- Use the Tauri save dialog and filesystem plugin on desktop.
- On web preview, use a Blob download.
- Phone may import a JSON package from a file input as a fallback when local Wi-Fi sync fails.

Export must not contain API keys or private keys.

## 8. Local Wi-Fi sync

### 8.1 Desktop server

Add a Rust sync module and Tauri commands:

- `sync_start(packageJson) -> SyncQr`
- `sync_status() -> SyncStatus`
- `sync_stop() -> ()`

Behavior:
- Generate a random 32-byte token.
- Bind `0.0.0.0:0` on an ephemeral port.
- Determine the primary LAN IPv4 address.
- Sign the exact `packageJson` string with the desktop Ed25519 key.
- QR payload:

```ts
{
  type: "sync",
  deviceId: string,
  publicKey: string,
  url: string,          // http://<lan-ip>:<port>/package/<token>
  issuedAt: number
}
```

- Serve `GET /package/<token>` once with `{ package, signature, publicKey }`.
- Add `Access-Control-Allow-Origin: *` and `Content-Type: application/json`.
- Expire after 5 minutes, stop after first successful response, and expose served/expired status.
- Bind only for the sync window. Stop on app close or explicit stop.
- Never serve API keys, keychain data, submissions, or private keys.

Implementation note: use a small HTTP server crate such as `tiny_http`; do not build a framework-heavy server. Use a LAN IP helper crate or a UDP socket route lookup. Validate the current crate versions at implementation time.

### 8.2 Android network access

Android WebView blocks cleartext HTTP by default at target SDK 37.

- Add a network security configuration that permits cleartext only for this local sync path, or set `android:usesCleartextTraffic="true"` with a documented reason if per-IP filtering is impractical.
- Keep all other traffic HTTPS.
- Do not add cleartext to `capacitor.config.ts` globally.
- The existing `INTERNET` permission is already present.

### 8.3 Phone link flow

1. Phone first run shows “Link desktop”.
2. Phone scans QR with the existing ML Kit scanner.
3. Parse and validate the sync payload. Reject non-HTTP, malformed, expired, or non-LAN-looking URLs.
4. Fetch the package with a 10-second timeout.
5. Verify the response `publicKey` equals the QR `publicKey`.
6. Verify the Ed25519 signature over the exact package string.
7. Validate `SyncPackage` with Zod, including profile, plan dates, and 1–31 day count.
8. Store profile, plan, pairing `{deviceId, publicKey, pairedAt}`, and reset the active completion state.
9. Allow “Try again” and “Paste package” fallback. Keep the QR visible on desktop until success.

On success:
- Desktop shows “Phone linked”.
- Phone opens Today with the plan day matching today, or the plan start screen if the plan starts later.
- Re-linking replaces the old profile and plan but keeps progress history. Warn that regenerated plans may use new task IDs.

### 8.4 Security notes

- Threat model is self-control plus casual tampering, not a hostile network.
- One-use random token and five-minute expiry prevent later fetches.
- The package signature prevents a modified response from being accepted.
- Trust-on-first-use for the pairing public key is accepted, matching the existing QR design.
- Do not log the token or package.

## 9. Desktop proofing flow

Desktop Learn tab:
1. Show plan days; select the day to work on. Default today.
2. Reuse existing task detail, coach, submission, and exam components.
3. Evaluation is stored locally with provider, raw response, verdict, score, and feedback.
4. Pass -> create completion QR:
   - `taskId`, `date`, random nonce, `exp` 10 minutes, optional score.
   - Sign with the desktop key.
   - Show QR and “Valid for 10 minutes, single use”.
5. Fail -> show gaps and feedback, allow resubmit.
6. Desktop never shows XP/streak as authoritative. It may show “Verified on desktop” for the day.

Remove from desktop:
- Today dashboard.
- Sample task picker.
- Blocking settings and permissions.
- Phone progress editing.
- Phone pairing scan controls.

Change `LearnScreen` to be desktop-oriented:
- Accept a plan task and evaluation callbacks.
- Keep the coach and manual fallback.
- Replace “mark quick complete” with desktop verification only for project/exam.
- Generate the completion QR after pass instead of updating progress.

## 10. Mobile flow

### 10.1 Shell

Tabs:

- Today
- Plan
- Progress
- Settings

No Learn, AI, profile, or task generation.

First run with no plan: Link screen only. After sync, normal tabs.

### 10.2 Today

- Show the plan day whose `date` equals local today.
- Before plan start: show start date and first task preview.
- After plan end: show plan complete state.
- Quick task:
  - Show objectives, steps, checklist, resources, countdown.
  - “Mark complete” calls `completeTask`.
  - Blocking lifts immediately.
- Project/exam:
  - Show details and “Submit on desktop”.
  - Primary action is “Scan completion QR”.
  - No local complete button.
  - Blocking remains until a valid QR is scanned.
- No sample task picker and no AI panel.
- If no task exists for today, stop blocking and show a simple “No task scheduled today”.

### 10.3 Plan

- List all plan days with date, title, kind, difficulty, and status: done, today, upcoming, missed.
- Selecting a day shows details. Past missed days remain missed; they do not become today’s task.
- Project/exam days show “Complete on desktop”.

### 10.4 Progress

Reuse the existing Progress screen. Portfolio and history continue to derive from `Progress.history`. Add plan-derived empty states.

### 10.5 Settings

- Daily deadline.
- Blocking enable.
- Blocked apps.
- Android permissions and monitoring panel.
- Linked desktop device and key prefix.
- “Link a new plan” (re-run sync).
- “Disconnect desktop” with confirmation.
- App version and privacy note.
- No AI provider settings.
- No profile editing.

### 10.6 Blocking rules

- Only apply blocking when today has a plan task and that task is not passed.
- When there is no task, before plan start, after plan end, or while linking, call `stopMonitoring` and pass no deadline.
- Quick completion sets `taskComplete=true`.
- Project/exam completion sets `taskComplete=true` only after signed QR verification.
- Keep the existing native service and BlockActivity. Fix the current no-task gap in `src/platform/capacitor.ts` and `src/App.tsx`/`MobileApp`.

## 11. Migration and compatibility

- Add a `migrations.ts` module that reads the v2 version key.
- Preserve mobile `progress`, `settings.blockConfig`, `device.id`, and `settings.ai`.
- Rename pairing `publicKeyPem` to `publicKey` on read.
- Preserve old profile fields where possible.
- Ignore the old single-task key. Do not mark a task complete from it.
- Keep XP history entries with optional title/difficulty/kind.
- On desktop, if a legacy profile exists, open onboarding at the review step with prefilled fields.
- Do not delete legacy data automatically. Add an optional “Reset setup” action in desktop settings.

## 12. Implementation phases

Each phase must leave the build green.

### Phase 1 — Domain and storage v2
- Add `LearnerProfile`, `SurveyAnswer`, `PlannedTask`, `PlanDay`, `LearningPlan`, `SyncPackage`.
- Add plan validation helpers: consecutive dates, 1–31 days, one item per day, stable IDs.
- Add completion payload score fields.
- Add storage keys, version key, and migration module.
- Rename pairing public key with migration.
- Add unit tests for schema validation, date validation, migration, and materialization.

### Phase 2 — Shell split
- Replace the shared `App.tsx` tab shell with `DesktopApp`, `MobileApp`, and `WebPreview`.
- Desktop first-run onboarding; mobile first-run link screen.
- Keep existing screens compiling but hide or adapt them per role.
- Add role-specific navigation.
- Add desktop survey wizard and agent brief draft.
- Add mobile “no plan” state.
- Remove shared AI/blocking/settings exposure from the wrong shell.

### Phase 3 — Desktop plan generation
- Add brief, outline, and batch prompts and generators.
- Add batch progress UI and validation/repair.
- Add manual batch paste mode.
- Add plan review and save.
- Add Markdown/JSON export.
- Add tests with a fake provider for outline, batches, invalid JSON, repair, date mismatch, and kind mismatch.

### Phase 4 — Local Wi-Fi sync
- Add Rust sync server, token, LAN URL, signature, status, stop.
- Add Tauri commands and TypeScript wrapper.
- Add desktop Link screen with QR and served status.
- Add mobile Link screen: scan, fetch, verify, validate, store, retry, paste fallback.
- Add Android cleartext configuration.
- Add tests for payload validation and verification; add a Rust test for token/lifecycle if practical.

### Phase 5 — Desktop proofing
- Adapt Learn screen to plan days.
- Keep coach, submission, exam, evaluation.
- Add signed completion QR with score.
- Remove desktop progress editing and blocking UI.
- Persist evaluations.
- Add tests for completion payload score and QR generation.

### Phase 6 — Mobile dashboard
- Materialize today’s task from the plan and config.
- Implement quick completion and project/exam proof gate.
- Add Today, Plan, and Settings splits.
- Reuse Progress.
- Fix blocking when no task exists.
- Ensure completion QR updates progress, nonce store, and blocking.
- Add tests for quick completion, project/exam rejection, and no-task blocking.

### Phase 7 — Cleanup and verification
- Remove obsolete sample-task, AI-on-phone, and shared settings code.
- Update copy for desktop/mobile roles.
- Run `npm run build`, `npm test`, `cargo check`, `npx cap sync android`, and Android debug build.
- On a physical Android device: link, fetch plan, complete quick task, reject project completion, scan signed project QR, verify XP/streak/block lift, and confirm no-task days do not block.
- Do not run a visual UI check unless the user asks.

## 13. Acceptance criteria

1. Fresh desktop install opens onboarding, not Today.
2. Completing the survey saves a detailed learner profile and editable agent brief.
3. The AI route chooser supports API key, local CLI, and manual free-chat fallback.
4. A 7-day plan generates one item per day, validates, saves, and exports.
5. A 31-day plan can be generated in batches without truncation.
6. Phone first run shows only Link desktop.
7. Phone on the same Wi-Fi scans one QR and receives profile and plan.
8. Tampered, expired, or wrong-key sync packages are rejected.
9. Phone Today shows the correct plan day.
10. Quick task completion awards XP and lifts blocking.
11. Project/exam cannot be completed on the phone without a signed QR.
12. Desktop pass creates a 10-minute single-use completion QR with score when available.
13. Phone scans that QR, awards XP, updates streak/badges, and lifts blocking.
14. Replayed or expired completion QR is rejected.
15. No task today means no blocking.
16. Desktop has no dashboard, sample task picker, blocking settings, or phone progress UI.
17. Phone has no AI, profile, plan generation, or coach UI.
18. Existing tests pass and new tests cover plan, sync, and completion rules.

## 14. Risks and mitigations

- **Large plan output truncation** → outline plus 7-day batches, repair per batch.
- **Coherence across batches** → shared outline, profile, and previous-day summaries in each batch prompt.
- **Local Wi-Fi blocked by firewall, AP isolation, or VPN** → show clear error, allow retry, provide JSON file import fallback.
- **Android cleartext policy** → scoped network config or documented global cleartext for this app only; no other HTTP endpoints.
- **Desktop has multiple network interfaces** → choose the default-route LAN IPv4; show the URL so the user can verify.
- **One-use sync server race** → 256-bit token, 5-minute expiry, signature verification, stop after first success.
- **Pairing key rotation** → invalidate old completions; force re-link; warn before rotating.
- **Plan regeneration changes task IDs** → preserve progress history, warn that plan statuses reset, allow re-sync.
- **No task / missed day blocking bug** → explicitly stop monitoring when no active today task.
- **Legacy data loss** → versioned migration, keep old keys, no automatic deletion.
- **AI manual mode is tedious for 31 days** → batch prompts, clear copy/paste state, allow skip and generate later.
- **Desktop and phone clocks differ** → completion expiry uses desktop time; phone checks `exp` with its own clock and reports clock skew.
- **User edits plan or profile on desktop after linking** → require “Link a new plan” to update the phone.
- **Export file contains learner data** → no secrets, document plaintext, user-chosen save location only.

## 15. Testing and verification

Unit tests:
- Profile normalization and migration.
- Plan date/count/kind validation.
- Plan batch merge and duplicate IDs.
- Sync package signature validation and tamper rejection.
- Completion score and nonce replay.
- Mobile task materialization.
- Quick vs project/exam completion gate.
- No-task blocking decision.

Rust tests:
- Token generation and single-use server lifecycle.
- Signature over the exact served package.
- Expiry and stop behavior.

Build gates:
- `npm run build`
- `npm test`
- `cargo check --manifest-path src-tauri/Cargo.toml`
- `npx cap sync android`
- `JAVA_HOME=/usr/lib/jvm/java-21-openjdk ./gradlew assembleDebug --no-daemon` in `android/`

Manual device script:
1. Desktop survey and plan generation.
2. Start local sync, scan on phone.
3. Verify plan appears and no profile setup is shown.
4. Set deadline in the near future and verify quick-task completion lifts blocking.
5. Create a project day, verify phone cannot self-complete it.
6. Submit and pass on desktop, scan QR, verify progress and block lift.
7. Replay the QR and verify rejection.
8. Set a day with no task and verify no blocking.

## 16. Assumptions and unresolved decisions

Assumptions:
- Local Wi-Fi sync is allowed and the phone can reach the desktop on the same network.
- One primary item per day is enough for v1.
- Quick tasks are self-verified; projects and exams require desktop proof.
- The existing local CLI/API/manual AI adapters are sufficient; no hosted AI.
- Browser preview is desktop by default and may expose a mobile role switch for development.
- The current safe-area fix is kept and committed before implementation.

Resolved:
- Desktop and mobile have different capabilities and screens.
- Phone can mark daily quick tasks complete.
- Plan is one primary item per day.
- Plan transfer is local Wi-Fi with one QR.

Unresolved:
- Final survey question wording and visual design.
- Whether the phone should show missed-day recovery tasks. Default: no, missed stays missed.
- Whether plan export/import beyond backup is needed if local sync is reliable.
- Final mascot and visual design work, deferred.
- iOS, deferred.

## 17. Preconditions before implementation

- Commit or discard the uncommitted safe-area changes.
- Revert the accidental empty `features = []` changes in `src-tauri/Cargo.toml` unless they are intentional.
- Create a dedicated feature branch from the development branch.
- Do not merge or push without explicit instruction.
