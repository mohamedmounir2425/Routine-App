# Design Tokens & Mobile-First Rules

> Relative token and class-based guidelines (no rigid hardcoded pixel specs). Keep UI light, consistent with `src/index.css` and `src/shared/theme/themeTokens.ts`.

## Spec Convention
- Future feature specs go in **`docs/specs/`** — one short Markdown file per feature.
- Each spec should reference `docs/00-project-context.md` (schema/components/Free Tier impact) and this file (tokens/mobile transforms).

## Theme & Color System
- **Source of truth:** CSS custom properties in `src/index.css` mirrored in `src/shared/theme/themeTokens.ts` (`@custom-variant dark`).
- **Presets:** `default`, `warm`, `obsidian` (must work cleanly in both Light and Dark modes).
- **Tier 1 — Neutrals & shadcn aliases:**
  - Surfaces: `bg-canvas`, `bg-surface`, `bg-surface-elevated`, `bg-subtle`, `bg-overlay`
  - Text: `text-primary`, `text-secondary`, `text-muted`, `text-on-accent`
  - Borders: `border-default`, `border-subtle`, `border-strong`
  - Aliases: `background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`
- **Tier 2 — Semantic Status:** `success`, `warning`, `danger`, `info` (each exposes `base`, `soft`, `border`, and `text` tokens).
- **Tier 3 — Space Accents:** Scoped via `[data-space="<space>"]` exposing `--space-primary`, `--space-primary-hover`, `--space-primary-fg`, `--space-soft`, `--space-border`, `--space-text`.
- **Tier 4 — Z-Index Scale:** Use tokens instead of arbitrary `z-*` values — `--z-base`, `--z-sticky`, `--z-nav`, `--z-overlay`, `--z-modal`, `--z-popover`, `--z-toast`.
- **Space Token Files:** `home.tokens.css`, `worship.tokens.css`, `clickup.tokens.css` (`--cu-*`), `calendar.tokens.css`, `gantt.tokens.css`, `marsa.tokens.css`. Boundary rule: `*.tokens.css` files may only declare `--*` custom properties.

## Typography & Directionality
- **Font families:** `Tajawal` (primary Arabic/UI), `Inter` (Latin/numeric), `Amiri` & `Aref Ruqaa` (Worship/editorial accents).
- **Relative scale (Tailwind classes):**
  - Page / task heading: `text-lg` to `text-xl` (`font-semibold` / `font-bold`)
  - Section title: `text-sm` to `text-base` (`font-semibold`)
  - Body & field values: `text-sm` (consumer) / `text-[13px]` or `text-xs` (dense workspace)
  - Labels, badges, metadata: `text-xs` (`text-muted` / `text-secondary`)
  - Numeric alignment (timers, counters, dates, currency): always apply `tabular-nums`.
- **Directionality:**
  - App default: `rtl`.
  - Work ClickUp workspace (`/work`): default `ltr` (to match ClickUp layout and hierarchy).
  - User-entered text and inputs (names, titles, descriptions, subtasks, comments): always set `dir="auto"` so mixed Arabic/English renders cleanly.

## Density, Radius, Borders & Shadows
- **Two intentional densities:**
  - **Consumer spaces** (`today`, `home`, `worship`, `health`, `plans`, `finance`, `marsa`): airy padding (`p-4` / `gap-3`–`gap-4`), comfortable row heights, generous touch spacing.
  - **Work workspace** (`/work`): compact ClickUp 3.0 rhythm (`gap-1.5`–`gap-2`, slim list/property rows, borderless inline fields by default with hover tint and focus ring).
- **Border radius scale:**
  - Small controls, buttons, inputs, status pills: `rounded-md` (avoid oversized `rounded-full` on form fields/buttons).
  - Popovers, menus, dropdowns, kanban cards: `rounded-lg`.
  - Modals, drawers, large sheets: `rounded-xl` (or `rounded-t-2xl` for mobile bottom sheets).
- **Borders & elevation:**
  - Prefer hairline `border border-subtle` / `border-default` over heavy drop shadows.
  - Use `shadow-sm` for resting cards when needed, `shadow-lg` for floating menus/popovers/modals only.
  - Inline editable fields stay borderless at rest (`hover:bg-black/[0.04] dark:hover:bg-white/[0.06]`, subtle border on focus).
- **Form inputs rule:** Zero native HTML `<select>` / unstyled `<input>` popups — use Radix/custom primitives (`WorkCompactSelect`, `ClickUpDateRangePicker`, `FormSelectPicker`, `input`, `textarea`).

## Mobile-First Breakpoints, Touch & Safe Areas
- **Breakpoints:**
  - Base (mobile-first): single-column, stacked controls, bottom sheets.
  - `sm` / `md`: tablet/compact laptop; `useIsMobile(768)` aligns with Tailwind `md`.
  - `lg`: persistent sidebars and multi-column desktop workspaces.
- **Viewport & safe areas:**
  - Use `min-h-dvh` / `h-dvh` (not rigid `100vh`) to handle mobile browser chrome.
  - Respect bottom safe areas on docks/sheets (`pb-[env(safe-area-inset-bottom)]`).
- **Touch targets:** Interactive buttons/icons on mobile should maintain `min-h-11 min-w-11` (accessible tap zone) even when the visual icon is small.
- **Scrolling & overflow:** Keep floating dropdowns vertical, searchable, single-line (`truncate`), and bounded (`max-h-* overflow-y-auto`) so they never wrap into giant pill clouds or clip off-screen.

## Mobile Transformation Patterns
- **Modal / Side Sheet → Bottom Sheet:** Use `ResponsiveOverlay` / `ConfirmOverlay` (Vaul drawer on `< md`, centered dialog on `>= md`).
- **Persistent Desktop Sidebar → Slide-over Drawer:** Track desktop collapse state separately from mobile drawer open state so navigating on desktop never auto-closes the sidebar, while mobile auto-closes after selection.
- **Table / Multi-Column Grid → Stacked Cards / Rows:** Collapse secondary metadata into compact icon/badge rows with `truncate` and progressive disclosure on tap.
- **Top Navbar → Bottom Dock:** Desktop `Navbar` + `SpaceContextBar` swaps to `MobileDock` / `BottomNavBar` on mobile-first spaces.
- **Two-Column Detail View → Stacked / Fullscreen:** Keep primary fields and actions first; collapse secondary panels (e.g., Activity/Focus rail) behind toggle icons or tabs on narrow screens.
- **Dismiss Behavior:** All popovers, date pickers, and selects must dismiss reliably on outside `pointerdown` (capture phase), `Escape`, or opening another popover.

## Popover & Modal Visual Craft Rules
> Use existing CSS/Tailwind v4 tokens, relative scales, and Radix primitives. **NO rigid hardcoded pixels, NO `antd`, NO native `<select>`, NO new ad-hoc `createPortal` modals.**

- **Surface & elevation:**
  - Hairline `border border-default` / `border-strong` + soft layered shadow (`shadow-lg`).
  - Consistent radius tokens (`rounded-lg` popovers/menus, `rounded-xl` desktop modals).
  - Explicit `--z-*` layering (`--z-popover`, `--z-modal`, `--z-overlay`) with subtle animated open/close transitions.
- **Standard popover anatomy:**
  - Optional embedded search input with crisp focus ring (`border-space-primary` / accent ring).
  - Subtle uppercase/muted group section headers (e.g. `Not started` / `Active` / `Closed`, `Assignees` / `People`).
  - Slim horizontal dividers (`border-subtle`), compact vertical row padding, subtle hover fill (`hover:bg-black/[0.04] dark:hover:bg-white/[0.06]`).
  - Trailing selection checkmark + optional muted desktop keyboard shortcut hint (e.g. `Ctrl1`–`Ctrl4`).
- **Special popover patterns:**
  - **Context (`...`) menu:** optional top segmented quick-action strip (`Copy link | Copy ID | New tab`) and optional full-width bottom primary action (`Sharing & Permissions`).
  - **Tags popover:** top selected-chips bar with `x` dismiss buttons above a searchable options list.
  - **Date range popover:** desktop 2-pane (start pane quick presets + top dual Start/End inputs with optional time + end pane calendar with connected rounded range highlight and circled Today); collapses cleanly to a stacked mobile layout.
- **Mobile rule (`< md` / `useIsMobile(768)`):**
  - Convert every popover and modal into `ResponsiveOverlay` / Vaul Bottom Sheet with `dvh` and `env(safe-area-inset-bottom)`.
  - Turn nested submenus into drill-down steps with a Back button inside the same Bottom Sheet.
