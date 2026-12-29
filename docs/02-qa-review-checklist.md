# Post-Implementation QA & Design Reviewer Checklist (Mandatory)

> Run this protocol **after completing edits and passing verification checks** for every implementation phase.  
> Spawn a **separate read-only sub-agent** (`TypeName: "research"`, `Role: "QA & Design Reviewer"`) — or perform a dedicated separate review pass against `git diff` if sub-agents are unavailable — to inspect every modified file.

## 1. Functional & Dead Controls
- Flag any button, toggle, switch, or menu item with an empty `onClick`, stub, missing state update, or silent error failure.
- Confirm async mutations show accurate loading/error/toast feedback and do not leave stale UI state.

## 2. Design & Visual Fidelity (`docs/01-design-tokens.md`)
- Consult the matching subfolder in [docs/references/INDEX.md](./references/INDEX.md) during each phase review to verify layout, spacing, and popover fidelity while respecting its **Ignore (out-of-scope)** column.
- Verify typography scale, vertical spacing density, border-radius consistency (`rounded-md` / `rounded-lg` / `rounded-xl` / `rounded-t-2xl`), hairline borders, soft layered shadows, and light/dark theme tokens (no rigid hardcoded pixel hacks or ad-hoc color literals).
- Verify popover/modal polish: embedded search input with crisp focus ring, grouped section headers, subtle dividers, trailing checkmarks / keyboard shortcut hints, explicit `--z-*` layering, and smooth open/close transitions.
- Flag any visual drift between components (e.g., mixed `antd`, Radix UI, legacy `src/components/common/Modal.tsx`, native `<select>`, or new ad-hoc `createPortal` modals).

## 3. Mobile `< md` & RTL/LTR Layout
- Verify touch targets on interactive controls are `>= min-h-11 min-w-11` on mobile (`< md` / `useIsMobile(768)`).
- Confirm zero hover-only actions on touch devices.
- Verify overlays/modals/sheets transform via `ResponsiveOverlay` / Vaul Bottom Sheet with `dvh` and `env(safe-area-inset-bottom)`.
- Verify logical CSS (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) and `dir="auto"` on user-entered text/inputs across both app `rtl` and `/work` `ltr`.

## 4. Supabase Free Tier & Boundaries
- Flag unfiltered Realtime listeners, unthrottled refetches, unbounded `select('*')` calls, missing `.limit()` caps, orphan Storage file risks, and sequential duplicate/delete RPC loops.
- Confirm zero `scripts/check-boundaries.mjs` violations and zero unauthorized schema/table bloat in `read_sync_snapshot()`.

## Output & Exit Criteria
- Report **concrete issues only** (`file:line` + exact fix) plus a final **`PASS` / `BLOCKED`** verdict.
- Fix any **critical functional or visual blocker** immediately, re-run `npm.cmd run check:boundaries`, `npx.cmd tsc -b`, `npm.cmd test`, and `npm.cmd run build`, and include the reviewer's verdict in the final summary.
