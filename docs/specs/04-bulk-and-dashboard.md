# Spec 04 — Bulk Action Bar & Dashboard View

> References: [00-project-context.md](../00-project-context.md) · [01-design-tokens.md](../01-design-tokens.md) · [01-sidebar-hierarchy.md](./01-sidebar-hierarchy.md) · [02-views.md](./02-views.md) · [03-task-modal.md](./03-task-modal.md).  
> Status: **Draft spec** (personal + small team scope; **ZERO new Supabase tables or columns**; `Inbox` intentionally skipped).

---

## 1. Existing Implementation Audit

- **Bulk / multi-select (needs building):**
  - `src/db/taskQueries.ts` only exposes single-item `saveTask`, `toggleTaskCompletion`, and `deleteTask` — no batch helpers exist yet.
  - `WorkListView.tsx` has no selection checkboxes or multi-select state.
  - Need: selection state, Dexie `bulkPut` / `bulkDelete` helpers, and the floating Bulk Action Bar.
- **Dashboard (needs upgrading):**
  - `src/features/work/WorkOverview.tsx` (`<WorkOverview embedded />`) is currently a static workday focus/execution screen (live timer, today/waiting lists, workday time engine, Project Hub links, ad-hoc `createPortal` modals) with no templates, charts, filters, or customizable widget grid.
  - Upgrade the `Dashboard` tab to accept scoped `activeTasks` / `projects` / `workstreams` directly from `WorkClickUpWorkspace` (**0 extra DB queries**; optionally keep the focus summary as a widget).
- **Installed libraries (`package.json`):**
  - **Charts:** `recharts` (`^3.11.3`).
  - **Counters (optional):** `@number-flow/react` (`^0.6.2`).
  - **Drag reorder:** `@dnd-kit/core` (`^6.3.1`), `@dnd-kit/sortable` (`^10.0.0`), `@dnd-kit/utilities` (`^3.2.2`).
  - **Grid layout:** **No `react-grid-layout` installed** — use a lightweight 12-column CSS Grid snap-to-grid layout with `@dnd-kit` drag reorder, discrete span resize presets (`colSpan: 3 | 4 | 6 | 12`, `rowSpan: 1 | 2`), and deterministic `Auto-layout` packing (**0 new npm packages**, no overlapping cards).

---

## 2. Part 1 — Bulk Action Bar (Core MVP — `List` & `Table` Views)

### Trigger & Surface
- Floating high-contrast dark surface bar anchored at viewport bottom (`--z-popover` / `--z-overlay`, `rounded-xl`, `shadow-lg`).
- Appears when 1+ tasks are selected; displays `N Tasks selected ×` clear button (`tabular-nums`).
- Header and group select-all checkboxes support fast batch selection.

### Actions (Unified Radix Popovers — No `antd` / Native `<select>`)
- **`Status`:** searchable grouped popover (`Not started` / `Active` / `Closed`; skip `Send notifications` toggle).
- **`Assignees`:** single assignee picker matching `life_tasks.assigned_user_id`.
- **`Dates`:** unified `ClickUpDateRangePicker` (start / due).
- **`Tags`:** Tags popover with top selected-chips bar.
- **`Move`:** searchable destination List / Folder picker (`WorkCompactSelect`).
- **`Copy / Duplicate`:** strictly respect Spec 01 Phase 0 cap & **strip `attachments: []`** on cloned tasks.
- **`Delete`:** gated by `ConfirmOverlay` + batched attachment path cleanup.
- **`More`:** `Priority` (`Ctrl1`–`Ctrl4` hints) and `Archive`.

### Backend & Free Tier Safety
- **Local Dexie:** execute inside a single Dexie transaction (`db.tasks.bulkPut` / `db.tasks.bulkDelete`) + single React state refresh + coalesced/throttled background sync writes (avoid N parallel `getSession()` calls or UI flicker).
- **Shared scopes:** use chunked/bulk Supabase mutations (`.in('id', ids)` / batch upsert) instead of N individual requests; relies on Spec 01 Phase 0 `workSharingService.ts` Realtime debouncing to prevent refetch storms.

### Mobile (`< md` / `useIsMobile(768)`)
- Float cleanly above bottom navigation (`pb-[env(safe-area-inset-bottom)]` + clearance above `MobileDock`).
- Show compact bar: `N ×` + `Status` + `Delete` + `More` (opens remaining actions inside a `ResponsiveOverlay` Vaul Bottom Sheet with `min-h-11` tap targets).

### Out of Scope
- `Brain` / AI button, `Custom Fields`, and `Send notifications` toggle.

---

## 3. Part 2 — Dashboard View (Core MVP — 100% Client-Side on Dexie Data)

### Templates Selector (When Empty / `+ New`)
- **`Simple Dashboard`:** KPI cards (`Unassigned`, `In Progress`, `Completed`) + `Tasks Completed This Week` list + `Workload by Status` stacked bar chart.
- **`Project Management`:** Everything in `Simple Dashboard` + `Total Tasks by Assignee` pie/donut chart + `Open Tasks by Assignee` bar chart + overdue / blocked (`depends_on_task_ids`) summary card.
- **`Start from scratch`:** Empty canvas + `Add card` button.

### Toolbar
- **`Filters`:** scope / status / assignee / date range — 100% client-side memoized selectors (**0 Supabase queries**).
- **`Customize`:** add / remove / reorder widgets, reset layout, and `Auto-layout` button.
- **`Add card`:** primary CTA to insert widgets from the built-in catalog.

### Layout Engine & Persistence
- **Desktop (`>= md`):** responsive 12-column snap-to-grid CSS Grid with `@dnd-kit` drag reorder, discrete span resize steps (`colSpan` / `rowSpan`), and deterministic `Auto-layout` packing (never overlapping raw absolute positioning).
- Persist widget list, sizes, order, active filters, and chosen template in account-scoped **`workspaceStorage`** (**0 DB writes, 0 server polling / no `Auto refresh` network calls**).

### Charts & Design Tokens
- Reuse **`recharts`** styled strictly with existing CSS theme tokens (`--cu-status-*`, `bg-surface`, `text-muted`, `border-subtle`) for Light/Dark parity.
- Apply `tabular-nums` on numbers, logical CSS (`ms-*`, `me-*`, `start-*`, `end-*`, `text-start`), and `dir="auto"` on task / assignee labels.

### Mobile (`< md` / `useIsMobile(768)`)
- Disable free-form drag & resize; auto-stack widgets vertically (compact 2-column KPI grid, full-width charts/lists).
- Provide simple move up/down buttons and visibility toggles inside a `Customize` Vaul Bottom Sheet (`ResponsiveOverlay`, `min-h-11` tap targets, `dvh`, `env(safe-area-inset-bottom)`).

### Out of Scope / Not Planned
- `AI Team Center`, `AI Executive Summary`, `Client Portal`, `Time Tracking` Business template, `Schedule report`, `Auto refresh` server polling, and `Inbox`.
