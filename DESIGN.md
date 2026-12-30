# OMOGRAB — Design System (`DESIGN.md`)

**Ecosystem:** ChrisBuilds  
**Mode:** Operate (high-velocity utility workbench)  
**Visual World:** Tactile Neo-Brutalist Print & Broadcast Console  
**Motion Doctrine:** Emil Kowalski (`emil-design-eng`)  
**Craft Floor:** Impeccable (`pbakaus/impeccable`)

---

## 1. Palette Tokens

| Token | Value | Purpose |
| --- | --- | --- |
| `--bg-canvas` | `#F7F5EE` | Warm archival paper workbench canvas |
| `--bg-surface` | `#FFFFFF` | Primary interactive panels and controls |
| `--bg-subtle` | `#ECE8DC` | Recessed track wells, secondary input wells, table headers |
| `--ink-primary` | `#111111` | Primary text, 2px borders, hard offset shadows |
| `--ink-secondary` | `#45423B` | Supporting copy (WCAG AA >= 4.5:1 on `#F7F5EE` and `#FFFFFF`) |
| `--accent-lime` | `#C8FF00` | Primary action buttons, active tool indicator |
| `--accent-cobalt` | `#2554FF` | Active processing state, focus rings, link accents |
| `--accent-amber` | `#FFB800` | Warning / credential required badges |
| `--accent-vermilion` | `#FF3B30` | Destructive actions, errors |
| `--accent-mint` | `#16A34A` | Verified / connected / completed states |

## 2. Typography

- **Display / Headings:** `Space Grotesk` (weights 600, 700; tracking `-0.03em`; balanced line wrapping)
- **Body / Controls:** `Plus Jakarta Sans` (weights 400, 500, 600, 700; prose capped at `65ch`)
- **Data / Measurements:** `JetBrains Mono` (strictly for timestamps, dimensions, byte sizes, bitrates, and status codes; `font-variant-numeric: tabular-nums`)

## 3. Structural & Impeccable Craft Rules

- **No kickers or eyebrows** above headings. Headings stand on their own.
- **No nested cards.** Panels sit directly on the archival canvas; internal subdivisions use crisp `2px` hairline dividers or recessed `#ECE8DC` wells.
- **Hard shadows are earned by the neo-brutalist world:** `4px 4px 0 #111111` on primary interactive blocks, `2px 2px 0 #111111` on compact controls. On `:active`, elements translate `(2px, 2px)` and reduce shadow to `2px 2px 0 #111111` for mechanical press feedback.
- **Icons:** Custom 1.75px stroke SVG icons only. Zero emojis or unicode symbol hacks.
- **Responsive Architecture:**
  - Desktop (`>= 1024px`): Fixed 240px left navigation rail + fluid workbench + inspector column.
  - Tablet (`768px–1023px`): Compact top bar + collapsible navigation drawer + 2-column or stacked workbench.
  - Mobile (`< 768px`): Compact top header + fixed bottom 5-tab navigation bar + full-width touch targets (`min-height: 44px`).

## 4. Motion Engineering (Emil Kowalski)

- **Easing Tokens:**
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (entrances, press states, popovers)
  - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` (on-screen element repositioning)
  - `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` (drawers, sheets, toasts)
- **Frequency Gate:**
  - Keyboard shortcuts & instant tab switches: **0ms** (no animation).
  - Button press feedback: `120ms var(--ease-out)`.
  - Popovers / dropdowns: `160ms var(--ease-out)`, starting at `scale(0.95)` + `opacity: 0` (never `scale(0)`).
  - Drawers / toasts: `260ms var(--ease-drawer)` enter, `200ms var(--ease-out)` exit.
- **Strict Rules:**
  - Never `transition: all`; name exact properties (`transform`, `opacity`, `box-shadow`, `background-color`).
  - Hover elevation gated inside `@media (hover: hover) and (pointer: fine)`.
  - `@media (prefers-reduced-motion: reduce)` replaces positional transforms with clean opacity fades.
