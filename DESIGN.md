# Skill Day Design System v4 — Modern Drafting

v4 reskins the whole app to the `MODERN_DESIGN.md` drawing-board system and adapts it to app surfaces. The change is presentation-only: props, state, storage keys, handlers, routing, validation, domain calls, and copy are unchanged except for the listed screen restructures. There is no mascot or robot and no new dependency.

## Direction

White page, hairline rules, black ink. Inter does the talking. IBM Plex Mono carries small labels, meta rows, and code. Black pills are the only filled controls. Sky and pink are graphics and tags, never small text. Depth is drawn with 1px rules and dotted stages, not shadows. The whole app stays on one canvas color.

Desktop is a setup and review surface with a 1200px ruled column and hatched outer gutters at wide widths. Phone is a ruled list with an underline tab bar. Onboarding is the same page with a thin progress rule and plain question text.

## Fonts

- Display, body, and UI: `"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` with `font-optical-sizing: auto`.
- Mono: `"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`.
- `index.html` loads Inter variable 400..700 and IBM Plex Mono 400/500/600 from Google Fonts. Offline fallback is the system UI stack and a system mono stack.
- `.font-display` keeps its name, now Inter with `letter-spacing: -0.02em`. Per-size tracking utilities may tighten larger headings to `-0.03em`.

## Adapted type scale

| Role | Size / weight | Use |
| --- | --- | --- |
| Phone hero | 34px / 400, line-height 1.08, tracking -0.03em | Today title |
| Verdict | 32px / 400, tracking tight | Passed. / Not yet. |
| Stat numeral | 40px / 400, tracking tight | Progress cells |
| Section heading | 20px / 600 | Card and screen headings |
| Wordmark | 17–19px / 600, tracking tight | App bars |
| Body | 14–15px / 400, line-height 1.6 | Copy, lists, feedback |
| Button / row name | 14px / 600 | Black pills, rows |
| Mono meta | 11–12px / 400–500, tracking 1.2px, uppercase for labels | Dates, counts, meta rows |
| Chip / tag | 11–12px / 500 | Status pills |
| Code | 13px / 400, line-height 1.6 | Manual prompt pane |

Mono labels sit under titles, inline in meta rows, in tags, or in stat cells. They are not eyebrows above headings.

## Color tokens

Defined in `src/index.css` under `@theme`. Legacy names are kept and remapped so most JSX survives.

| Token | Hex | Use |
| --- | --- | --- |
| `--color-canvas` / `--color-paper` / `--color-card` | `#FFFFFF` | Page, cards, fields, pills |
| `--color-canvas-soft` | `#FAFAFA` | Hover, user bubble |
| `--color-hairline` | `#F2F2F3` | Rows, columns, internal rules |
| `--color-hairline-strong` / `--color-line` | `#D9DADC` | Card rings, shell chrome, field rings |
| `--color-chip` | `#EDEDEE` | Neutral tags |
| `--color-stage` | `#F9F9F9` | Dotted stage panels |
| `--color-ink` / `--color-heading` | `#030712` | Text, wordmark, black pills |
| `--color-body` | `#364153` | Body copy |
| `--color-muted` | `#4A5565` | Secondary copy |
| `--color-ink-soft` / `--color-soft` | `#6A7282` | Meta, labels, future rows |
| `--color-faint` / `--color-ink-faint` / `--color-hint` | `#99A1AF` | Disabled and decorative only |
| `--color-sky` | `#00A6F4` | Graphic only: underline, dot, indicator |
| `--color-sky-deep` | `#00598A` | Text-safe sky, pass text, done fill |
| `--color-sky-tint` | `#E6F8FF` | Selected and pass tint |
| `--color-sky-line` | `#74D4FF` | Link underline, selected border |
| `--color-pink` | `#F6339A` | Graphic only |
| `--color-pink-deep` | `#C2186B` | Error, danger, fail text |
| `--color-pink-tint` | `#FAEAF3` | Error and fail tint |
| `--color-fuchsia` / `--color-fuchsia-deep` | `#E12AFB` / `#A21CAF` | Small mono labels only |
| `--color-disabled` | `#EDEDEE` | Disabled pill fill |
| `--color-track` | `#EDEDEE` | Progress track |

Green is removed. Correct and pass states use sky. Blocked, error, fail, and danger states use pink. Selection, current navigation, and progress use ink and sky. Sky and pink are never small text on white.

## Contrast

Measured with WCAG relative luminance.

| Pair | Ratio | Use |
| --- | --- | --- |
| Ink `#030712` on white | 20.13:1 | Headlines, titles, pills |
| Body `#364153` on white | 10.30:1 | Body copy |
| Muted `#4A5565` on white | 7.56:1 | Secondary copy |
| Soft `#6A7282` on white | 4.84:1 | Meta labels |
| Soft `#6A7282` on `#FAFAFA` | 4.63:1 | Soft copy on hover/soft surfaces |
| Sky-deep `#00598A` on sky tint `#E6F8FF` | 6.88:1 | Selected and pass tags |
| Sky-deep `#00598A` on white | 7.51:1 | Links, pass text |
| Pink-deep `#C2186B` on white | 5.77:1 | Error and danger text |
| Pink-deep `#C2186B` on pink tint `#FAEAF3` | 4.98:1 | Error and fail tags |
| Fuchsia-deep `#A21CAF` on white | 6.32:1 | Small mono labels |
| White on ink pill | 20.13:1 | Primary button |
| Faint `#99A1AF` on white | 2.60:1 | Disabled only, exempt |

Sky `#00A6F4` on white is 2.71:1. It is graphic only. Pink `#F6339A` and fuchsia `#E12AFB` follow the same rule.

## Shape and elevation

- Cards: 16px radius, 1px hairline-strong ring, flat.
- Tiles: 12px radius, 1px hairline-strong ring, flat, 44px minimum height.
- Pills: 9999px radius, 40px tall on desktop and 48px on phone.
- Fields: 8px radius, 40px tall (textareas auto).
- Plates and segmented items: 6px radius.
- Rows: no card, 1px hairline divider.
- No box shadows outside the dotted stage texture.

## Components

- `.push-btn`: flat ink pill, 14px/600 Inter, sentence case, 20px inline padding. Variants green, blue, sky are the same ink pill. White is a white ringed pill with ink text. Coral is a white ringed pill with pink-deep text. Disabled is `#EDEDEE` with faint text and no border. Hover `#1C202A`; active only changes opacity.
- `.card`: white, 1px hairline-strong ring, 16px radius, flat.
- `.tile`: white, 1px ring, 12px radius. Selected is sky tint with sky-line ring and sky-deep text.
- `.field`: white, 40px high, 1px hairline-strong ring, 8px radius. Focus adds a sky border and a 3px sky-tint ring. Caret is sky-deep.
- `.fat-bar`: 8px track `#EDEDEE`, pill. Default fill ink. `.fat-bar-red` fill pink-deep. `.fat-bar-done` fill sky-deep. `.fat-bar-white` remaps to ink for legacy calls.
- `.chip`: neutral pill `#EDEDEE`, 11–12px ink text. XP icon is sky-deep, streak icon ink, done icon sky-deep. Text stays ink.
- `.segmented`: transparent track, 8px gap. Items are white hairline rings; the active item is an ink fill with white text.
- `.node`: square 36px plate, 6px radius, 1px hairline ring, ink mono/icon. Done is ink with white check. Today keeps a sky-deep 1.5px border and an ink star. Locked is stage fill with soft text. The old lip shadows and ring are removed; `pop-in` motion stays.
- `.popover`: dotted stage panel, 1px ring, 16px radius, ink text, no pointer. `.popover-neutral` is a plain white panel.
- `.banner-green`: transparent, ink text. `.banner-correct`: sky tint, sky-deep text. `.banner-incorrect`: pink tint, pink-deep text.
- `.bubble`: neutralized to transparent, borderless, padding-free text so onboarding questions read as plain headings.
- `.stamp`: deleted. The Review verdict is typographic.
- `.tabbar-pill`: sliding 3px sky underline with the existing transform transition.
- `.text-link`: ink semibold with a 2px sky-line underline. `.text-btn` shares the same link styling so legacy links do not stay uppercase.
- `.code-pane`: raised code surface `#1C202A`, 12px radius, `#E8F6FF` mono 13px, sky caret. Used for the read-only manual plan prompt.
- `.stage-dotted`: reusable stage texture: `#F9F9F9` with 12px radial dots `#E5E5E5`.
- Focus: 2px sky-deep outline with 2px offset for buttons, links, and role buttons. Inputs use the ring above. Selection is sky tint with ink text.
- `.hatch-margins`: at 1280px and wider the outer shell shows a 315-degree hairline hatch outside the 1200px column.

## Shells

- Desktop: no sidebar. A sticky 57px white top bar with a hairline bottom holds the wordmark at left and text links at right. The active link is ink with a 2px sky underline. Below `md`, the links hide and an icon tab bar with the same sky underline takes over. Main is a 1200px column with `border-x` hairlines and 16/40px insets. The root carries `.hatch-margins`.
- Phone: sticky white header with a hairline bottom and a 19px wordmark. XP and streak are neutral chips. The bottom tab bar has a hairline top, icon-only buttons, ink active / soft inactive icons, and the sliding sky underline.

## Per-surface notes

### Today

Title first, then a mono meta row (date, plan, minutes, XP), then the screen-time meter. Blocked uses the pink band and pink-deep title; complete uses the sky band. Past and today rows are ruled list rows with a square plate, date, subline, and status tag. Future rows show only date and locked state. Tapping today opens the dotted stage with one black pill; tapping the stage expands task details. Past rows expand details inline. Choice-pending keeps the Pick 1 tiles and their select-plus-expand behavior.

### Plan (phone)

Ruled day rows with square plates and status tags. Future rows stay locked and carry no task content. Expanded details keep the existing `expand-region` behavior.

### Progress

Stat tiles become a 2×2 grid of white cells separated by 1px hairline-strong lines. Mono soft labels, ink numerals, small ink icons. The XP card keeps the ink progress fill.

### Settings

Cards, fields, segmented controls, and neutral chips carry the token remap. Permission state dots are sky-deep when granted and pink-deep when missing. Permission actions are white ringed pills. Danger actions are white ringed pills with pink-deep text.

### Link

QR sits in a white ringed card. Sync and scan actions are ink pills. Paste toggles use `.text-link`.

### Desktop Plan

Form fields and labels use the field and label styles. Day options stay tiles with select-plus-expand. The manual prompt is `.code-pane`; the paste box stays a field. Export and generate actions are black or white pills.

### Desktop Review

Picker entries are ruled directory rows: mono date, 14px ink title, status tag. Selected rows get sky tint and an ink left bar. The verdict is typographic: 32px Inter heading, mono score, body feedback, and body-sm lists. Coach messages are ringed rows (user soft canvas, assistant white). Exam choices are ringed rows; checked rows take an ink border and sky tint. The completion QR keeps its white plate.

### Onboarding

The question is plain 20px heading text; answer tiles are unchanged. The progress track is 4px with an ink fill. Footers are white with a hairline top. Skip uses the link style. All step logic and state are unchanged.

## Deviations from `MODERN_DESIGN.md`

- No ghosted utility-class captions. Faint ink is used only for disabled or decorative marks.
- No mono eyebrows above headings. Mono appears under titles, inline, in tags, and in stat cells.
- Sky and pink are darkened to sky-deep and pink-deep for any small text; raw sky and pink are graphics only.
- Mobile pills are 48px tall for touch, not the 40px desktop height.
- Body line-height is 1.6 rather than 1.75 to suit dense app copy.
- `.chip-done` uses a sky-deep check, not pink-deep, so a passed tag never reads as a failure. Text stays ink.
- `fuchsia-deep` is `#A21CAF`, which passes 6.32:1 on white; it is reserved for at most one small mono label per view.
- The Today hero title is 34px on phone, so the display line-height is 1.08 rather than 1.
- The app keeps the existing behavior grammar: tap-to-expand rows, one primary action per surface, and a sliding underline tab indicator.

## Verification and limits

- `npm test` passes (9 files, 66 tests).
- `npm run build` passes.
- Legacy skin hexes and fonts are removed from `src/index.css`, `index.html`, and `ReviewScreen`.
- The `.stamp` class and its only JSX use are deleted.
- Visual rhythm, real-device safe areas, and OS font scaling were checked by construction and contrast math, not by a running UI screenshot or device test.
- Offline font fallback is the system UI and mono stacks.
- Capacitor and Tauri chrome still rely on the existing safe-area variables; only colors and layout changed.

## Manual plan, phone link, and textareas

Manual generation asks for the complete plan in a single reply: one fenced `json` code block shaped `{"title": string, "days": [{"date": "YYYY-MM-DD", "tasks": [task objects]}]}`, validated for exact day count, consecutive dates, and options per day.

The desktop Plan page shows no plan preview. A saved plan appears as a compact status card with its title, a mono meta row (days, options per day, generatedBy label), and the export actions. Day rows, option tiles, and task details are not shown.

Link is no longer a desktop tab. Plan, Review, and Settings are the only tabs, and the Link panel sits at the bottom of the Plan page under "Send to phone".

Every textarea uses the shared AutoTextarea component and grows to fit its content. `textarea.field` and `textarea.code-pane` disable resize and hide overflow.

## AI approval flow

Every generated project and exam task carries an 8-character approval code from the plan. Generation overwrites any code the AI supplied, so the AI never controls the value.

Desktop Review shows one "Approval prompt" card for the selected task. The learner copies it into their own AI chat. For projects the agent asks for proof of work, checks each requirement, and asks probing questions. For theory and exams the agent runs a short quiz built from the objectives, grades strictly, and allows one retry round. Only after a pass does the agent end its reply with `APPROVAL CODE: XXXXXXXX`.

The phone marks a task complete in one of two ways:

- Approval required: enter the code from the agent. The code is compared locally against the value stored in the synced plan, so verification works offline. A wrong code keeps the task open and shows the gaps message.
- Approval off: mark the task complete directly with no code.

The "AI approval" switch in mobile Settings controls this per device. When it is off, project and exam tasks use the direct-complete path. Legacy plans without codes also fall back to direct completion when approval is on but no code exists.

Threat model: this is soft integrity. The code rides inside the prompt as a base64 token, which is friction, not cryptography. A determined user can decode it. This is the same class of trust as the old manual verdict paste. The goal is to gate the honest flow behind an agent check and to stop the code from being visible up front.

The desktop evaluation, submission, verdict paste, and completion QR flows are removed. Desktop Review keeps the task picker and Coach. `domain/qr.ts` and `platform/qr-tauri.ts` remain in the tree for the signed sync path even though Review no longer calls them.

## Mobile setup flow

First run opens an 8-step OnboardingWizard full-screen: name, general goal, skills with levels and per-skill focus, why now, constraints, formats, anything else, and review. The review step regenerates the learner brief from those answers. Completing the survey saves the profile and lands on Today.

The builder renders PlanScreen only and holds start date, plan length, minutes per day, and options per day. Create plan prompt builds the one-shot manual prompt; the learner copies it, pastes the JSON reply, and the reply is validated before the plan is saved. A saved plan drops into the tab UI.

Existing users reach the same flow from Settings (Edit plan and New plan), from Today's Create plan empty state, and from Plan (Generate new plan). The builder has a plain Back to tabs. New plan skips the name step and keeps the existing display name.


## Addendum: fully mobile, manual-only AI

The app is mobile-only. The desktop shell (Tauri), QR linking, pairing, Wi-Fi sync, desktop AI providers, and the AI approval flow are removed.

- Entry is always `MobileApp`; the web build is a development preview of the phone UI.
- A saved profile always opens the tabs, with Today default. The builder is no longer a gate.
- Plan generation uses manual paste only: copy `buildManualPlanPrompt`, paste the reply, validate with `parseManualPlan`, then assemble. `@tauri-apps/api` and the provider selector are removed.
- Settings has a two-tap Reset stats action that clears XP, streak, completed tasks, and today's task choices.
- The wizard header is sticky with the same safe-area padding as `.app-header`.
- Tasks complete directly on the phone for every kind. There is no approval-code entry and no desktop proof.
- Old pairing and device storage keys may remain on installed phones; they are no longer read. Stored plans parse as before.

## Addendum: per-skill focus, builder minutes, settings, celebration, chrome

- `skillLevels` rows now carry `{ name, level, focus }`. The survey asks for a focus inside each skill card and no longer has a standalone specific-focus step. The wizard has 8 steps, or 7 when opened from New plan with the name step skipped. Stored profiles keep the legacy top-level `specificFocus` field but new prompts do not use it.
- Daily minutes moved out of the survey and into the builder. The builder persists the chosen minutes with the profile before building the prompt, and the prompt reads the updated value.
- Settings no longer has Edit survey. It has an editable name that saves on blur or Enter, an Edit plan button that opens the builder, and a New plan button that opens the survey without the name step.
- Progress always shows the level bar and the Level, XP, Streak, and Done tiles, including at zero.
- The builder is the only place for start date, plan length, minutes per day, and options per day.
- The phone header uses `max(calc(0.5rem + var(--sat)), 1.25rem)` top padding. The tab bar uses `pt-1.5`, 44px buttons, and `calc(0.4rem + var(--sab))` bottom padding.
- Completing the last chosen task in a plan opens a full-screen "Plan complete!" overlay with the plan title, days, total XP, one Nice! button, and 16 CSS confetti pieces. It only opens on the completion transition, not on load. Reduced motion hides the confetti.
