# Skill Day Design System v3 — Field Journal + Workshop

This document records the v3 visual system for the Skill Day shells. It replaces the v2 Duolingo-clone surface, which is now an anti-reference: no bright candy green, no sky-blue toys, no rounded bubbly controls, no character or mascot. v3 is a pocket field notebook on a maker's bench: warm paper, ruled ground, tan binding lines, ink text, rubber stamps, and a dashed route through the work.

The change is presentation-only. Every screen keeps its props, state, storage keys, handlers, routing, validation, domain calls, layout structure, and copy. Class names in JSX are unchanged except where a text color had to follow a remapped surface. There is no mascot or robot anywhere.

## Direction

Paper is the ground. Ink is the voice. Green is the primary action and completion. Route blue is selection, navigation, and progress. Stamp orange marks today and streaks; brick red marks blocked or incorrect states. Panels sit flat on the ruled page, controls look pressed by hand, and one dashed line suggests a path through the notebook.

## Type

- Display: `"Fraunces", Georgia, "Times New Roman", serif`, weight 600–700 for headings, wordmarks, dates, and banner titles.
- Body: `"Archivo", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`, weight 500 at 17px/25px.
- Buttons and labels: Archivo 700 uppercase, letter-spacing .5px.
- Stamps: Archivo 700 uppercase, 13px, letter-spacing 1px.
- `font-variant-numeric: tabular-nums` on chips.
- `index.html` loads Archivo 400–700 and Fraunces opsz 9..144 at 600–700 from Google Fonts with `display=swap`. The same entry serves web, Capacitor, and Tauri. Offline fallback is Georgia and the system UI stack.

## Color tokens

Defined in `src/index.css` under `@theme` and emitted as CSS variables. Legacy names are kept; values are remapped.

| Token | Hex | Use |
| --- | --- | --- |
| `--color-canvas` / `--color-paper` | `#FAF6EE` | Paper ground, app shells |
| `--color-card` / `--color-panel` | `#FFFDF7` | Panels, cards, fields, chips |
| `--color-heading` / `--color-ink` | `#22303C` | Headings, atlas banner, popover ground |
| `--color-body` | `#33424E` | Body copy |
| `--color-muted` / `--color-ink-soft` | `#5A6B74` | Secondary copy, nav, hints |
| `--color-hint` | `#A79E8A` | Disabled text only |
| `--color-line` | `#DCD0B4` | 2px borders and rules |
| `--color-tan` | `#D8CDB4` | Tile and node lip |
| `--color-rule` | `#C9B98E` | Dashed route line |
| `--color-track` | `#E7DCC2` | Progress bar track |
| `--color-track-light` | `#EFE7D2` | Segmented track |
| `--color-disabled` | `#E9E2CE` | Disabled button fill |
| `--color-selected` | `#DCE9F5` | Selected fill |
| `--color-selected-border` | `#2563A8` | Selected card border, nav ring |
| `--color-selected-strong` | `#2563A8` | Focus outline, caret |
| `--color-selected-ink` | `#1D5FA8` | Selected text |
| `--color-selection` | `#C9DDF2` | Text selection fill |
| `--color-leaf` | `#237A36` | Primary action fill, done node |
| `--color-leaf-lip` | `#185C27` | Green button lip |
| `--color-leaf-ink` | `#166534` | Green ink text |
| `--color-sky` | `#2563A8` | Route blue fill, progress |
| `--color-sky-lip` | `#1B4E85` | Blue button lip |
| `--color-sky-ink` | `#1D5FA8` | Blue ink text |
| `--color-sunny` | `#2563A8` | XP accent, kept token name |
| `--color-sunny-ink` | `#1D5FA8` | XP text |
| `--color-coral` | `#C2432B` | Brick danger fill |
| `--color-coral-lip` | `#99331F` | Brick button lip |
| `--color-coral-ink` | `#9C2B1B` | Error text |
| `--color-correct` | `#DFF0DC` | Correct banner fill |
| `--color-correct-ink` | `#14532D` | Correct banner text |
| `--color-incorrect` | `#F9E2D8` | Incorrect banner fill |
| `--color-streak` | `#E8590C` | Streak flame, today node |
| `--color-stamp` | `#A83E00` | Stamp and stamp-orange text |
| `--color-stamp-pass` | `#166534` | Pass stamp |
| `--color-stamp-orange` | `#E8590C` | Today node fill |
| `--color-stamp-orange-lip` | `#B34700` | Today node shade |
| `--color-popover-sub` | `#C7D0D6` | Secondary text on navy |
| `--color-hover` | `#F0E8D6` | Nav hover |
| `--color-purple` | `#7A5A3A` | Reserved, unused |

## Contrast

Measured against the paper ground or the stated fill. All body pairs pass 4.5:1; large text and non-text marks pass 3:1.

- Ink `#22303C` on paper `#FAF6EE`: 12.52:1.
- Body `#33424E` on paper: 9.60:1.
- Muted `#5A6B74` on paper: 5.14:1.
- Paper on ink navy: 12.52:1.
- Popover sub `#C7D0D6` on ink navy: 8.63:1.
- White on stamp green `#237A36`: 5.37:1.
- White on route blue `#2563A8`: 6.12:1.
- Selected ink `#1D5FA8` on `#DCE9F5`: 5.23:1.
- Green ink `#166534` on correct `#DFF0DC`: 5.99:1.
- Correct ink `#14532D` on correct: 7.65:1.
- Brick ink `#9C2B1B` on blocked `#F9E2D8`: 6.09:1.
- White on brick `#C2432B`: 5.08:1.
- Stamp orange ink `#A83E00` on paper: 5.81:1; on blocked fill 5.04:1.
- Pass green ink on paper: 6.61:1.
- Hint `#A79E8A` is 2.47:1 and is therefore limited to disabled text.

No draft value needed darkening for a required pair. The disabled hint was already outside the body floor.

## Radii and shape

| Use | Radius |
| --- | --- |
| Cards, banners, popovers, tiles, buttons | 12px |
| Inputs | 10px |
| Segmented item | 9px |
| Stamp | 4px |
| Chips | 6px |
| Nodes, progress bars | 50% or pill |

## Components

All reusable classes live as plain CSS in `src/index.css`. Existing class names are preserved.

- `.card`: panel `#FFFDF7`, 2px tan line, 12px radius, flat, 18px padding.
- `.tile`: panel fill, 2px line, 12px radius, `0 2px 0 #D8CDB4` lip. Hover border `#C9B98E`. `.is-selected`: `#DCE9F5` fill, route-blue border and lip, selected ink.
- `.push-btn`: 12px radius, Archivo 700 uppercase 17px, letter-spacing .5px, `0 4px 0` lip, active down 4px with no shadow. Green uses `#237A36`/`#185C27` with white text. Blue uses `#2563A8`/`#1B4E85` with white text. White uses panel fill, ink text, tan lip. Coral uses `#C2432B`/`#99331F` with white text. Disabled is `#E9E2CE` with `#A79E8A` and no shadow.
- `.fat-bar`: warm `#E7DCC2` track, 16px pill, route-blue fill, inset white highlight. `.fat-bar-yellow` stays route blue for XP; `.fat-bar-red` uses brick; `.fat-bar-white` uses paper fill on dark surfaces.
- `.node`: panel fill, 2px tan border, tan `0 5px 0` shade, ink icon. `.node-done`: stamp green with white check. `.node-today`: stamp orange `#E8590C` with white icon and `#B34700` shade. `.node-locked`: panel fill with warm-grey lock. `.node-sm` uses a 3px shade. The today ring's progress stroke is paper over the orange fill.
- `.path`: relative container with a centered 2px dashed `#C9B98E` line behind the rows. Each `.node-row` is relative above the line. Desktop rows alternate ±36px; mobile ±24px.
- `.chip`: panel tag with 2px line, 6px radius, ink text, tabular numerals. `.chip-xp` uses selected ink and a route-blue bolt. `.chip-streak` uses `#A83E00` text and an orange flame. `.chip-done` uses green ink and a green check.
- `.segmented`: `#EFE7D2` track. Active item is selected-blue tint `#DCE9F5` with selected ink and a 2px route-blue inset ring.
- `.bubble`: notebook margin note. Panel fill, 2px line, 12px radius, soft `0 2px 10px rgba(34,48,60,.08)` shadow, recolored left tail.
- `.popover`: ink-navy `#22303C` ground, 12px radius, paper text, recolored upward square pointer. `.popover-sub` is `#C7D0D6`. `.popover-neutral` returns to panel fill, line border, ink title, muted sub. The white push button inside is unchanged.
- `.banner`: 12px radius. `.banner-green` is now the ink-navy atlas header with paper text. `.banner-correct` is `#DFF0DC`/`#14532D`. `.banner-incorrect` is `#F9E2D8`/`#9C2B1B`.
- `.field`: panel fill, 2px line, 10px radius, 48px minimum. Placeholder uses muted ink so it clears the body floor; hint is reserved for disabled states.
- `.text-btn` and `.nav-item`: Archivo 700 or 600 uppercase with .5px spacing. Nav hover is `#F0E8D6`; active nav is selected tint with a route-blue inset ring.
- `.stamp`: inline-block rubber stamp, 13px Archivo 700, 1px spacing, orange ink `#A83E00`, 2px border, 1.5px outline offset 3px, 4px radius, `rotate(-4deg)`, translucent paper fill. `.stamp-pass` uses green ink `#166534`. Stamps appear on the Review verdict and never replace the heading text.
- `.expand-region`, `.pop-in`, `.tabbar-pill`: retained motion. Reduced motion disables them.
- Focus is a 2px `#2563A8` outline with 2px offset. Selection is `#C9DDF2`. Caret is `#2563A8`. Scrollbars are thin tan.

Icons remain inline SVG components using `currentColor`. No emoji or unicode icon glyphs are used.

## Ruled paper

`body` paints `#FAF6EE` with a faint repeating rule every 28px at `rgba(34,48,60,.045)`. App roots are transparent so the rules reach the ground. Sticky headers, tab bars, sidebars, and onboarding footers use the opaque paper token so content scrolls cleanly beneath them. Cards, tiles, fields, and popovers stay opaque panels, so the rules show only on the open page.

## Per-surface notes

### Phone — pocket notebook

Paper ground, paper app chrome, ruled page. The wordmark is green ink. XP and streak chips are small paper tags. The bottom nav keeps its sliding selected pill in blueprint tint. The Today banner is the ink-navy atlas header with paper text, a warm screen-time track, and a dashed route down the page. Today's node is a stamp-orange mark; done nodes are green; locked nodes are paper with a warm-grey lock.

### Desktop — workbench

Paper workbench with a paper sidebar and 2px binding line. Active nav is a blueprint-tint row with a route-blue ring. Main content sits directly on the ruled page; each tool or result is a panel. Review keeps the task picker, verdict, completion QR, coach, and submission, but the verdict banner carries a rotated PASSED or NOT YET stamp in its top-right corner.

### Onboarding

Full-page transparent root over the ruled ground, with a paper footer. The question is a notebook margin bubble with no character. Answers stay tiles; fields stay panel inputs; the progress track stays green.

### Shared

`TaskDetails` and `QrImage` keep their props and structure. The QR keeps its white plate because scannability depends on it. Details remain flat inside tiles, popovers, and expanded cards.

## Boundaries and limits

- No new dependency. Fonts load from Google Fonts; offline falls back to Georgia and the system stack.
- JSX copy, layout, handlers, state, and class names are frozen. Only banner and popover text colors changed where an old dark class would have failed on the new navy or ink surface.
- The ruled-paper line and stamp scale were checked by construction and contrast math, not by a running UI screenshot. Actual rhythm on small screens is unverified.
- The dashed route line is drawn behind the node rows at 50% width. It is intentionally decorative and does not encode progress.
- Banner text fixes reach only the Today screen; other banners use inherited component colors. If a future screen puts an explicit dark text class on `.banner-green`, that screen needs the same paper-text override.
- `.fat-bar-yellow` keeps its legacy name but now paints route blue, matching the XP accent. `.node-today` is now orange, distinct from done green.
- The `.stamp` is decorative and hidden from assistive technology at its one current use; the heading already states the verdict.
