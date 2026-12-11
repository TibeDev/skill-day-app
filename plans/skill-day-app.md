# Skill Day App — MVP Implementation Plan

Grounding: `PRODUCT.md` (408 lines) is the full product vision. Repo currently contains only that file — no git repo, no code, no `package.json`.

Confirmed decisions (2026-12-11):

- MVP platforms: Android (Capacitor) + desktop (Tauri). iOS deferred until entitlement path is proven.
- One shared frontend: React + TypeScript + Vite + Tailwind, feeding both shells.
- v1 storage: local-only, no account, no backend, no cloud sync.
- AI (desktop): BYOK direct-API + ACP-headless subprocess + manual copy/paste fallback. No built-in paid AI in v1.
- Distribution: public release eventually. Design decisions must not block store approval later (no AccessibilityService blocking in v1).

## 1. Goal and user-visible behavior

Earn your screen time: pick a daily skill (Easy/Medium/Hard), finish it before a deadline, or selected social apps stay blocked on the phone until it is done.

MVP loop:

1. Desktop onboarding chat (AI asks guided + free-text questions) → user profile.
2. AI proposes today's skill in the chosen difficulty, with objectives, steps, resources, exercise/project spec or exam spec, and an explicit pass definition.
3. Phone shows today's task, deadline time, and the blocklist. User picks task there (or desktop pushed via QR/manual code — see §6).
4. At deadline, if task incomplete, Android blocks listed apps. Block screen explains why and offers "Open today's task".
5. User learns: phone guidance for Easy/quick tasks; desktop coach chat + project/exam for Medium/Hard.
6. Desktop evaluates project submission or exam. Pass → desktop shows signed, expiring QR.
7. Phone scans QR → verifies signature + expiry + single-use → task complete, blocks lifted, XP/streak awarded.

## 2. Scope and non-goals

In scope (MVP): onboarding profile, AI task generation (3 difficulties), project mode, exam mode, AI evaluation with pass/fail, Android app blocking, QR completion, XP/streaks/badges (local), settings (deadline, blocklist, AI provider config).

Explicit non-goals for v1:

- iOS blocking (FamilyControls entitlement is per-bundle-ID, app + 3 extensions = 4 Apple approvals; file requests only when iOS becomes a committed target. Sources: developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement, developer.apple.com/documentation/managedsettings).
- Cloud accounts/sync, social features, leaderboards.
- Built-in hosted AI (someone must pay per call and hold keys server-side).
- Blocking inside apps (e.g. Reels-only) or blocking websites in browsers.
- Desktop-side app blocking.
- Polished mascot animation beyond a state-driven SVG component (see §9).

## 3. Architecture

One Vite React build, two shells, thin platform ports. No `if (isNative)` scattered in components.

```
src/                      shared React UI + domain logic (only code written once)
  domain/                 types, task/exam/project schemas (Zod), XP/streak rules, token verify
  platform/               port interfaces + adapters
    index.ts              picks adapter by runtime (Tauri / Capacitor / web-mock)
    tauri.ts              desktop adapter (invoke commands)
    capacitor.ts          mobile adapter (Capacitor plugins)
    web-mock.ts           browser dev fallback (localStorage, fake block state)
  ai/                     provider adapters returning structured JSON (§7)
  features/               onboarding, today, learn, project, exam, blocked, settings, stats
src-tauri/                Rust: commands for AI subprocess, secure key store, file reads, QR signing
android/                  Capacitor project + custom Kotlin blocker plugin (the only big native chunk)
capacitor.config.ts
```

Commands (dev/build):

- Web dev: `npm run dev`
- Desktop: `npm run tauri dev` / `npm run tauri build`
- Android: `npm run build && npx cap sync android && npx cap open android`

Storage (local-only, behind `platform/storage` port so it can be swapped for SQLite/sync later):

- Desktop: Tauri plugin-store (JSON files) for v1; API keys in OS keychain via Rust (`keyring` crate), never in the JSON store and never sent anywhere except the configured provider.
- Phone: Capacitor Preferences for key/value state + `@capacitor-community/sqlite` only if/when querying needs it. Ship Preferences first (ponytail: no query needs in MVP).

Why split storage per device instead of syncing: there is no server in v1. The two devices agree through exactly two QR payloads — a pairing QR (§6) and a completion QR. Progress/XP live on each device and may diverge; that is accepted MVP debt, recorded here. Adding sync later means implementing the same storage port against a backend, not rewriting features.

## 4. Data model (shared domain types)

```ts
UserProfile { id, goals, interests[], currentLevel, dailyMinutes, targetSkills[], createdAt }
DailyTask   { id, date, difficulty: 'easy'|'medium'|'hard', title, objectives[],
              steps[], resources[{label,url}], estMinutes, deadlineISO,
              kind: 'project'|'exam'|'quick', spec: ProjectSpec|ExamSpec|QuickSpec,
              status: 'todo'|'in_progress'|'passed'|'failed'|'expired', evaluationId? }
ProjectSpec { brief, deliverables[], requirements[] (checkable), rubric[] }
ExamSpec    { topic, passScore, questions[{id, kind: 'mcq'|'short'|'scenario', prompt, choices?, answerKey?}] }
Submission  { id, taskId, kind: 'text'|'files'|'images', text?, fileRefs[], submittedAt }
Evaluation  { id, submissionId|examId, verdict: 'pass'|'fail', score?, feedback, metRequirements[], gaps[], rawResponse, provider }
BlockConfig { enabled, deadlineTime: 'HH:MM', blockedPackages[] (Android package names, user-picked) }
Progress    { xp, level, streakDays, lastCompletedDate, badges[], history[{taskId,date,xpEarned}] }
AiSettings  { mode: 'api'|'acp'|'manual', baseUrl?, model?, acpCommand?, acpArgs[] }
Pairing     { deviceId, publicKeyPem, pairedAt }   // phone side after scanning pairing QR
```

Levels/XP rules (keep table-driven, one place): Easy 50 XP, Medium 150 XP, Hard 300 XP, streak bonus +10/day capped, level thresholds every 500 XP cumulative. Badges: first pass, 7-day streak, first Hard, 10 projects, exam ace (≥90%). This table is the anti-gaming guardrail from PRODUCT.md §8: XP only on verified pass.

## 5. Android blocking (Capacitor custom plugin, Kotlin)

Do not use AccessibilityService in v1: instant + can see inside apps, but highest Google Play policy risk and declaration burden. UsageStats path is Play-safe enough for a self-control app.

Plugin `BlockerPlugin` exposes to TypeScript: `setBlockedPackages`, `setDeadline`, `startMonitoring`, `stopMonitoring`, `getPermissionStatus`, `openUsageAccessSettings`, `openOverlaySettings`, `scanQrCode` (camera, via `@capacitor-mlkit/barcode-scanning` or built-in camera plugin — decide at implementation spike, MLKit preferred), `isTaskCompleteToday`.

Native behavior:

- Foreground service (declared `FOREGROUND_SERVICE_SPECIAL_USE`, Android 14+ Play declaration) polls `UsageStatsManager.queryEvents()` every ~700ms for `ACTIVITY_RESUMED`, keeping last-known foreground package (events are sparse; never reset state on empty result).
- If foreground package ∈ blocklist AND now ≥ deadline AND today's task not passed → show full-screen blocking Activity over it (launched from the service; background activity launch restrictions on Android 10+ make the from-service/foreground path the reliable one). Re-trigger on Home/Back attempts; never block own package (deadlock guard).
- `BOOT_COMPLETED` receiver re-arms the service; also re-check on app open. Accept OEM battery-kill risk: onboarding copy tells user to exempt app from battery optimization.
- Permissions requiring manual Settings grant (documented in onboarding, deep-linked from app): `PACKAGE_USAGE_STATS` (Usage access), `SYSTEM_ALERT_WINDOW` (Display over other apps). Plus `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`.
- Known limits to state in UI/docs: ~0.5–1s of the blocked app may flash before the block screen; browser/web versions of social sites are not blocked in v1; a determined user can kill the service (self-control threat model, not parental-control).

The blocking Activity is native Android UI (simple layout): mascot mark, "Finish <task> to unlock", today's task title, button deep-linking into the Capacitor app's Today screen. Native, not WebView, so it cannot hang on JS.

Deadline scheduling: phone-local. WorkManager/AlarmManager not needed if foreground service compares clock each poll; deadline is just a time-of-day gate. Clock-change edge: if device time moves backwards past deadline after passing, ignore (completion is date-stamped).

## 6. Pairing and completion QR (security design)

Threat model: user cheating themselves, plus casual QR forgery/replay. Not nation-state. Design for that, cheaply.

1. Desktop generates an Ed25519 keypair on first run (private key in OS keychain via Rust; never exported).
2. Pairing: desktop shows pairing QR `{type:'pair', deviceId, publicKey, issuedAt}`. Phone scans once, stores public key. Re-pairing rotates key (old completions invalid).
3. Completion: on pass, Rust signs payload `{type:'complete', taskId, date, nonce, exp}` (exp = 10 min). QR shows payload + signature (compact JSON, base64url).
4. Phone verifies: signature against paired public key, `exp` not passed, nonce not in used-nonce set (stored locally), taskId matches a task the phone knows or accepts as authoritative-from-desktop for that date.
5. Mark complete, lift blocks, award XP. Nonce burned even on replay attempt.

If user has not paired yet, phone shows "Pair with desktop first" — completion QR without pairing is rejected by design. This is why pairing exists even in local-only MVP: without a shared key, anyone could mint a completion QR.

Task agreement before pairing exists: phone generates/selects today's task locally? To avoid dual AI generation diverging, source of truth for task content in MVP: desktop generates, and the day's plan reaches the phone inside the pairing/completion payloads or via a same-day "today plan" QR the desktop shows each morning. Simplest flow that works: phone can request a task from locally-stored profile copy? No — ponytail cut: in MVP the daily task is created on desktop, shown as a QR ("Send today's task to phone"), scanned by phone, which then owns the deadline/blocking for that task. Phone-only task browsing (PRODUCT.md §4) is a post-MVP sync feature. Easy tasks completable entirely on phone still pass through desktop evaluation/QR in MVP; note as UX debt.

## 7. AI integration (desktop only; phone never calls AI in v1)

One port, three adapters, all returning validated structured JSON (Zod schemas in `domain/`). Prompt → demand JSON-only output → parse → on parse failure, one repair round-trip ("your last reply was not valid JSON, fix it") → still failing = surface error + offer manual paste mode. Never trust free-form text as a verdict.

### 7a. BYOK direct API (default)

One OpenAI-compatible adapter covers most providers: configurable `baseUrl`, API key, model. Defaults offered: OpenAI, OpenRouter, Groq, DeepSeek, Gemini (OpenAI-compatible endpoint), Ollama local (`http://localhost:11434/v1`, no key). Calls made from Rust (key stays out of the WebView/JS heap as much as Tauri allows; key storage in OS keychain). This one adapter replaces per-provider SDKs.

### 7b. ACP headless (reuse arc-editor pattern, minimal)

Verified precedent: `/home/tibevdb/Documents/Apps/arc-editor` runs Tauri+React with a Rust ACP client (`src-tauri/src/agent/acp.rs`, `src-tauri/src/agent/manager/runtime/acp.rs`, provider catalog in `catalog.rs`: `claude-agent-acp`, `cursor-agent acp`, `grok agent stdio`, `agy acp`, `muse acp`, `pi-acp`, plus OpenCode/Codex non-ACP paths). Copy the shape, not the AgentManager: a single-purpose Rust module that spawns the configured command, speaks ACP v1 JSON-RPC over stdio (`initialize` → `session/new` with empty temp `cwd` → `session/prompt` → collect `session/update` text), with a hard timeout and stderr tail in errors.

Safety rules specific to this app:

- `cwd` = empty app-data sandbox dir. No user project folder.
- Auto-reject every `session/request_permission` (deny-all policy). The learning coach/evaluator needs no tools; all needed content (submission text, spec, rubric) goes in the prompt.
- Detect binary on PATH; show install hint per provider (arc-editor catalog pattern); never auto-install.
- Config: user picks command line in settings (e.g. `opencode acp`, `gemini --acp`, `claude-agent-acp`). Default-detection order is a settings affordance, not magic.
- Spike in Phase 2 compares full ACP client vs each CLI's own headless one-shot (`opencode run`, `claude -p`, `gemini -p` style). Ship whichever passes structured-output reliability tests with less code; ACP is preferred when it works because permissions/streaming are uniform. Do not build both beyond the spike.

### 7c. Manual copy/paste (always available, zero-config floor)

Generate self-contained prompt (spec + criteria + "answer with this JSON schema"), buttons: Copy prompt, Open ChatGPT/Gemini (browser), paste answer back → same Zod validation → same verdict path. This is the guaranteed-free path from PRODUCT.md §5 Option 2; no browser automation, no scraping (not permitted/robust).

Onboarding, task generation, coach chat, evaluation, and exam generation all go through this port. Coach chat is the only multi-turn surface; API adapter keeps message history in desktop store, ACP adapter keeps one session per task, manual mode is stateless (prompt includes transcript).

## 8. Screens

Shared shell (responsive: same routes, desktop shows two-column learn view, phone single-column):

Desktop-first: Onboarding (chat + free text), Today/Plan (proposed task, accept/regenerate), Coach (chat anchored to task), Project (spec, requirements checklist, submit files/text/images, file picker via Tauri dialog, read text/image files in Rust, size-capped), Exam (runner, timer optional), Result+QR, Library/History (portfolio of passed projects), Stats (XP/streak/badges), Settings (AI mode/provider/key, ACP command, deadline shared copy).

Phone-first: Today (task, deadline countdown, blocklist status), Pick (browse Easy/Medium/Hard if task arrived from desktop; MVP-fixed per §6), Blocked overlay (native), Scan (pair + completion), Progress (streak/XP/badges/history), Settings (blocklist picker = installed-app list from native plugin filtered to common social apps + all-apps fallback, deadline time, permission toggles with deep links).

App picker on Android: list launchable packages via native plugin; preselect known social packages if installed. package names only — no usage-data upload anywhere (all local).

## 9. Mascot and design

Original robot mark (not Grok/Duolingo copies): inline SVG component with named states (`idle`, `thinking`, `happy`, `encourage`, `celebrate`, `blocked`), CSS keyframe bob/blink, respect `prefers-reduced-motion`. MVP: 4 states (idle/happy/encourage/blocked) + celebrate on pass. No Lottie/Rive dependency in v1.

Design refs (Quizlet cleanliness + Duolingo gamification energy) are in PRODUCT.md §9; user said design docs follow later. Treat visual design as Phase 6 polish: build MVP screens with Tailwind tokens (one palette, rounded cards, big touch targets ≥48px on phone) so the later design pass is token/component edits, not architecture. Do not load UI-design skills or invent branding now.

## 10. Implementation phases (ordered, each independently demoable)

Phase 0 — Scaffold + ports (no features)
        Vite React TS Tailwind app; `src/domain` types/schemas; `platform` port interfaces + web-mock adapter; Tauri shell builds hello-world; Capacitor Android shell installs on device/emulator. Git init + `dev` branch first (repo is not a git repo yet).
        Exit: same UI opens in browser, desktop window, and Android emulator.

Phase 1 — Local loop without AI or blocking
        Manual task create (hardcoded sample tasks per difficulty), Today screen, deadline/blocklist settings stored locally (blocking stubbed: status only), XP/streak on manual "mark complete", pairing QR skeleton.
        Exit: phone+desktop demo the daily loop with fake data.

Phase 2 — AI port: BYOK + manual paste
        Rust commands: call OpenAI-compatible endpoint, keychain secrets; Zod-validated generation for profile summary, daily task (all 3 difficulties), project spec, exam spec; manual paste adapter sharing the same schemas. Unit tests: valid/invalid JSON, repair retry, schema rejection.
        Exit: desktop generates a real personalized task end-to-end with user's own key or paste.

Phase 3 — ACP headless spike + adapter (if spike passes)
        Rust ACP stdio client (deny-all permissions, sandbox cwd, timeout); compare vs CLI one-shot modes on: structured output reliability, startup time, error clarity. Keep winner behind same port; delete loser.
        Exit: same generation/evaluation flows work with zero API keys pasted into the app (user's CLI login used).

Phase 4 — Learn + submit + evaluate (desktop)
        Coach chat per task; project submission (text + files/images, Rust-side read, caps); exam runner + grading; evaluation verdict → pass/fail UI with requirement-by-requirement feedback. Fail = actionable retry path, not dead end.
        Exit: complete a Medium project and an exam against a real provider; verdicts match rubric visibly.

Phase 5 — Android blocking + QR completion (the differentiator, highest risk — spike early if schedule slips)
        Kotlin plugin: foreground service + UsageStats polling + blocking Activity + boot re-arm + permission deep links; Ed25519 pairing + signed completion QR (Rust sign, TS verify with `@noble/ed25519` or WebCrypto); nonce store.
        Exit on physical device: set deadline 2 min out, open TikTok/Instagram, get blocked; pass task on desktop, scan, unblocked; replayed/expired QR rejected.

Phase 6 — Gamification + portfolio polish
        XP/levels/badges/streaks wiring everywhere, history/portfolio views, mascot states, empty/error states, onboarding permission education flow.
        Exit: PRODUCT.md §8 list demonstrable locally.

Phase 7 — Release readiness (public, per decision)
        Android: Play declarations (Usage Access prominent disclosure, SYSTEM_ALERT_WINDOW justification, FOREGROUND_SERVICE_SPECIAL_USE declaration, privacy policy URL — needs a hosted page), signing, closed track. Desktop: Tauri bundling Win/macOS/Linux via CI matrix (cannot cross-compile), code-signing notes.
        iOS: only after entitlement requests filed + approved; separate plan addendum.

Spike ordering note: Phase 5's blocker is the riskiest unknown; if time is short, pull a 1-day blocker spike (poll+overlay only, no UI) to the front of Phase 1.5 before building learn/evaluate on top of an unproven core promise.

## 11. Risks and mitigations

- Android OEMs kill foreground services / battery optimization → onboarding exemption instructions, boot re-arm, re-check on open; test on Samsung/Pixel-class devices, not emulator only.
- Android 15+ FGS-from-background restrictions → keep service persistent once started; show overlay first before any restart attempt.
- Play review rejects overlay/usage-access → prominent disclosure before permission, no AccessibilityService (v1), privacy policy, justification screenshots; worst case ship sideload APK + GitHub releases while appealing.
- Structured-output failures from BYOK models (small/cheap models especially) → Zod + 1 repair retry + manual-paste fallback + model hint in settings ("JSON-capable model recommended").
- ACP agents with tool access misbehaving → sandbox cwd, deny-all permissions, timeout, kill process group on cancel.
- Evaluation gaming (user submits trivial work, charm the evaluator) → rubric/checkable requirements in spec, verdict requires per-requirement evidence, raw AI response stored with evaluation for audit.
- QR forgery/replay → Ed25519 pairing + 10-min expiry + single-use nonce (§6). Residual: user can modify own phone app — accepted (self-control model).
- Clock manipulation to dodge deadline → date-stamped completion; deadline gate uses monotonic elapsed checks in service where feasible. Accepted residual.
- Scope: mascot, portfolio, badges balloon → phases above gate them behind the working loop.

## 12. Testing and verification

- Unit (Vitest): domain XP/streak, schema validation, token verify (valid/expired/replayed/wrong-key), deadline gate logic.
- Rust unit tests: ACP framing/JSON-RPC, prompt assembly, file-read caps, signing.
- Manual device script (Phase 5 exit criteria above) — blocking cannot be proven in emulator alone.
- Build gates: `tsc -b`, `vite build`, `cargo test` (src-tauri), Android Gradle build. Run when >3 files changed or per phase exit.
- UI check: ask before running (opens Tauri window/browser takes focus). Recommend yes at Phase 4 and Phase 6 overviews only.

## 13. Assumptions and unresolved decisions

Assumed (low-risk, revisit at Phase 0):
- npm (matches arc-editor), Tailwind v4, React 19.
- Desktop targets Win/macOS/Linux eventually; dev machine is Linux.
- Single user per install; no multi-profile.

Unresolved (user to decide during implementation):
- BYOK provider defaults list order and whether to deep-link users to get keys.
- Whether Easy tasks may be completed phone-only via desktop-evaluated QR (MVP: no, §6) — first post-MVP candidate: phone-side exam-lite for Easy.
- Sync trigger: second device with no path to share QR (e.g. task started on phone away from desktop) — the local-only project's known breaking case; decide before public launch whether sync (small backend) replaces QR task transfer.
- iOS: file FamilyControls entitlement requests (4 bundle IDs) the day iOS becomes committed, not before.
- Mascot final art direction (design docs pending per PRODUCT.md §9).

## References

- Shared Tauri+Capacitor shells pattern: sik.limited "Capacitor vs Tauri" (2026), robertmarshall.dev one-codebase Vite→5 platforms (2026-07-15).
- Android blocking: developer.android.com `PACKAGE_USAGE_STATS`/`SYSTEM_ALERT_WINDOW` references; UsageStats-vs-Accessibility tradeoffs (dev.to, Focsy/ReClaim engineering posts, 2026).
- iOS: developer.apple.com FamilyControls/ManagedSettings/DeviceActivity docs; per-bundle-ID entitlement approvals.
- ACP: agentclientprotocol.com introduction/agents; `opencode acp`, `gemini --acp` launch commands; acpx headless client (github.com/openclaw/acpx).
- Local precedent: `/home/tibevdb/Documents/Apps/arc-editor` — Tauri 2 + React 19, Rust ACP client `src-tauri/src/agent/acp.rs`, provider catalog `src-tauri/src/agent/catalog.rs`.
