# Spec 02 — Work Views, Tabs, Toolbar & Customize View

> References: [00-project-context.md](../00-project-context.md) · [01-design-tokens.md](../01-design-tokens.md) · [01-sidebar-hierarchy.md](./01-sidebar-hierarchy.md).  
> Status: **Draft spec** (personal + small team scope; strictly client-side on Dexie data; **ZERO new Supabase tables or columns**).  
> Prerequisite: `Share this List` CTA remains gated by **Phase 0 prerequisites** in [01-sidebar-hierarchy.md](./01-sidebar-hierarchy.md) (`workSharingService.ts` Realtime/select hardening, `duplicateProject` attachment fix).

---

## 1. Existing Implementation Audit (`/work` — Reuse, Don't Rebuild)

- **View Tabs (`WorkWorkspaceHeader.tsx` / `WorkClickUpWorkspace.tsx`):**
  - **Built:** `List` (`WorkListView`), `Board` (`WorkKanbanView`), `Calendar` (`ClickUpCalendar`), `Gantt` (`ClickUpGantt`), and `Dashboard` (`WorkOverview embedded`). `WorkFocusView` lives separately on `/work/focus`.
  - **Not built yet (Core MVP target):** `Table` view is planned in this spec alongside existing `List`, `Board`, `Calendar`, `Gantt`, and `Dashboard`. Skip `Channel`, `Dashboard` expansion, and `+ View` multi-view builder.
- **Already built in List / Board / Toolbar:**
  - Collapsible group headers with counts for `status`, `priority`, `workstream`, and `project`.
  - `QuickAddRow` (`+ Add Task`) inside each group + top primary `+ Task` button.
  - Expandable client-side search, single-field `Priority` filter, single `showCompleted` toggle.
  - Board card-field toggles (`boardCardFields`: cover, context, dates, priority, tags, subtasks, time), Board subtask expand toggle, Execution Queue toggle.
  - Inline status, priority, unified date range (`ClickUpDateRangePicker`), time estimate, subtask CRUD, favorite star, live focus timer, and `Share` header trigger.
- **Missing (target of this spec):**
  - `Group by`: `Assignee`, `Tags`, `Due date` + `Ascending` / `Descending` sort direction.
  - 3-mode `Subtasks`: `Collapsed` (default) | `Expanded` | `Separate`.
  - List `Columns / Fields` visibility toggles.
  - Multi-criteria client-side `Filter` builder (`Status`, `Tags`, `Due date`, `Priority`, `Assignee`, `Archived/Closed`).
  - Separate `Closed` quick toggles for `Tasks` and `Subtasks`.
  - `Assignee` multi-select filter (with `Unassigned` + counts) + `Me Mode` quick avatar toggle.
  - Unified `Customize View` + `Layout Options` persisted in account-scoped `workspaceStorage`.
  - Lightweight metadata pills + `Cancel` button on inline `QuickAddRow`.
  - `Pin description` banner for active Lists.
- **`projects` Schema Check (Include vs Defer):**
  - **Already present on `public.projects` / `LifeProject`:** `description`, `start_date`, `target_date`, `review_date`, `status`, `color`, `icon`, `is_favorite`, `is_archived`, and Dev Hub fields → **Include** lightweight `Pin description` toggle (pin state in `workspaceStorage`, content from `projects.description`) and optional List dates display.
  - **Missing on `public.projects`:** List-level `assignee` and `priority` → **Defer** both (do NOT add new DB columns).

---

## 2. Functional Scope — Core MVP (100% Client-Side on Dexie / In-Memory Shared State)

### View Tabs Bar
- Keep active Core MVP views: `List`, `Board`, `Table`, `Calendar`, `Gantt`, and `Dashboard`.
- Reuse existing `ClickUpCalendar`, `ClickUpGantt`, and `WorkOverview` (`embedded`).
- Skip `Channel` and `+ View` multi-view builder.
- Scroll horizontally cleanly on narrow viewports without wrapping awkwardly.

### Table View (Core MVP)
- **Spreadsheet-style rows:** row index numbers (`1, 2, 3...`, `tabular-nums`) at inline-start alongside checkbox, status dot, and open-task-modal expand icon (hover on desktop; visible/tap-accessible `min-h-11` on mobile `< md`).
- **Inline cell editing:** reuses unified Radix popovers (`Status`, `Assignee`, `Due date`, `Priority` with `Ctrl1`–`Ctrl4` hints — exclude `Personal Priorities` and `Prioritize with AI`).
- **Date formatting:** relative labels (`Today`, `Yesterday`) with semantic danger color tokens for overdue dates.
- **Trailing `+` column button:** opens a searchable **"Show / Hide Columns"** popover strictly exposing existing built-in `life_tasks` fields + client-derived `Progress (Auto)` (`subtasks` / `checklists` completion %):
  - `Name` (sticky at inline-start, locked), `Status`, `Assignee` (single `assigned_user_id`), `Due date`, `Start date`, `Deadline` (`deadline_at`), `Priority`, `Tags`, `Estimate` (`estimated_minutes`), `Tracked` (`actual_minutes`), `Progress (Auto)`, `Subtasks count`, `Dependencies`, `Recurring`, `Attachments count`.
  - **ZERO dynamic custom fields.**
- **Bottom inline quick-add row:** `Task Name` (`dir="auto"`) + lightweight metadata pills + `Cancel` / `Save`.
- **Quick-Create modal:** keep **Task** only (skip `Doc`, `Reminder`, `Whiteboard`, `Dashboard` tabs and AI description button).
- Client-side sort, filter, and column visibility persisted in account-scoped `workspaceStorage` (**0 Supabase queries**).

### Toolbar Controls
- **`Group by`:** `Status`, `Assignee`, `Priority`, `Tags`, `Due date` (+ existing `Workstream` / `Project` when viewing multi-list scope) + `Ascending` / `Descending` sort toggle. *(Skip `Task Type`.)*
- **`Subtasks` display mode:** `Collapsed` (default), `Expanded`, `Separate`.
- **`Columns / Fields` visibility:** toggles strictly for **existing built-in task fields**:
  - `Task Name` (locked)
  - `Assignee`, `Due date`, `Start date`, `Priority`, `Tags`
  - `Comments` / `Checklists` / `Attachments` counts
  - `Time`, `Project / Location`, `Dependencies / Blocked`
- **`Filter` builder (client-side):** `Status`, `Tags`, `Due date`, `Priority`, `Assignee`, `Archived / Closed` — **no AI filter bar**.
- **`Closed` quick toggle:** separate toggles for `Tasks` and `Subtasks`.
- **`Assignee` filter + `Me Mode`:** multi-select (`Me` + accepted `share_grants` collaborators + `Unassigned` with `tabular-nums` counts) + quick `Me Mode` avatar toggle.
- **Inline client-side `Search`:** expandable input filtering local tasks/tags (0 Supabase calls).
- **`Customize View` + `Layout Options` (persisted in `workspaceStorage`, zero DB tables):**
  - `Wrap text`
  - `Show empty statuses`
  - `Show closed tasks` / `Show closed subtasks`
  - `Show task locations` (when in multi-list scope)
  - `Default to Me Mode`
  - `Autosave` / `Save view` (local)
  - `Reset view to defaults`

### List Body & Quick Add
- Collapsible status/group headers with `tabular-nums` item counts.
- Optional pinned List description banner reading `projects.description` (`dir="auto"`).
- Inline `+ Add Task` row inside each group: title (`dir="auto"`) + lightweight quick metadata pills (Due date, Priority, Assignee) + `Cancel` / `Save`, plus top primary `Add Task` button.
- `Share this List` CTA wired strictly to existing `share_grants` flow, guarded by Spec 01 Phase 0 prerequisites.

### Board View (Core MVP)
> Zero new DB tables or columns; aligned with [01-design-tokens.md](../01-design-tokens.md), [01-sidebar-hierarchy.md](./01-sidebar-hierarchy.md), and [03-task-modal.md](./03-task-modal.md).

- **Column styling & header:**
  - Subtle semantic status-tinted column surface (matching existing light/dark CSS theme tokens) with rounded container.
  - Sticky column header: colored status pill with icon + `tabular-nums` count + collapse button (`<`) + `...` menu (`Collapse group` only — omit `Automate status`, `Rename` status, and `Edit statuses`) + `+` quick-add trigger.
  - **Collapsed column rail (desktop):** narrow vertical strip displaying rotated status pill (`dir="auto"`) + count; clicking expands. Persist collapsed column IDs **per scope** in account-scoped `workspaceStorage` (zero DB writes, replacing raw `localStorage` in `WorkKanbanView.tsx`).
  - Sticky/persistent `+ Add Task` trigger at top (when empty) or bottom of column.
- **Inline Quick-Add card (`+`):**
  - Inline bordered card at top of column: `Task Name...` input (`dir="auto"`) + `Save` CTA (`Enter` submits, `Esc` cancels) + compact vertical quick-action rows (`Add assignee`, `Add dates`, `Add priority`, `Add tag`) reusing the unified Radix popovers.
- **Card anatomy & existing data badges (zero schema additions):**
  - Title (`dir="auto"`) + compact indicators mapped strictly to existing `life_tasks` fields: description icon, attachments clip + count, checklist progress (`0/1`), dependency/blocked indicator (`depends_on_task_ids`), warning icon where applicable, assignee avatar (single `assigned_user_id`, or placeholder when empty), date chip (`Today` / `Yesterday` / range, semantic danger color for overdue), priority flag, colored tag pills, and expandable `X subtasks` footer toggle (inline mini list with complete/open actions).
  - Inline popover editing directly on card metadata chips/icons (assignee, dates, priority, tags) without opening the Task modal.
  - Card display toggles in `Customize` (persisted in `workspaceStorage`, replacing raw `localStorage`): empty-field placeholders, description / tag / checklist / dependency / subtask indicators, and optional cover thumbnail.
- **Drag & drop & empty states:**
  - Cross-column drag updates the active `Group by` field (`Status`, `Priority`, or `Assignee`) optimistically; within-column reorder updates `boardOrder` cleanly without excessive refetches.
  - Empty columns remain valid drop targets with clear visual highlight.
- **Cover image guardrail (Free Tier):**
  - Keep **card cover thumbnails OFF by default** (`showCover: false`) and do NOT add a separate cover upload feature; if later toggled on, lazily render an existing compressed image attachment from `task-attachments` only (flag Storage Egress risk).

---

## 3. Out of Scope / Not Planned

### Deferred — Evaluate After MVP (NOT in Schema Now)
- **Lightweight Custom Columns (`Money`, `Text`, `Number`, `Checkbox`, `Dropdown`, `Phone / Website`):** if later needed (e.g., budgeting or contractor contacts), use a **flat, capped (max ~5–8 per List) JSON approach** rather than a dynamic EAV engine — protecting `read_sync_snapshot()` and mobile performance.
- List-level `Assignee` and `Priority` (not in `projects` schema) and List-level file attachments (not covered by `task-attachments` migration — Storage / egress risk).

### Permanently Out of Scope
- `Formula`, `Rollup`, `Signature`, `Voting`, `Button`, `Rating`, `Location`, `Relationship`, custom `Files` field, and `Personal Priorities`.
- All AI features / suggestions / autofill (`Ask AI`, AI filter builder, `Prioritize with AI`, AI actions, AI description button).
- `+ Explore fields & columns` / dynamic EAV custom-field engines.
- `Task Type` grouping or fields.
- `Channel`, `SyncUp`, `Automate`, `Dashboard` expansion, `Manage`, and `+ View` multi-view builder.
- Heavy view controls: `Protect view`, `Private view`, `Export view`, `Fast load mode` (already offline-first via Dexie), `Share single view`, `Show tasks/subtasks from other Lists`, `Assigned comments` filters, and complex/server `Calculate` column aggregates (trivial client-side count/time sum only).
- **Board status & layout exclusions:** `Edit statuses` (custom per-List/Folder statuses, `Inherit vs Custom`, status templates), `Automate status`, `+ Add group` for creating custom statuses, **WIP Limits**, dual **Swimlanes**, and dedicated cover upload/resize settings.

---

## 4. Responsive, Visual & Consistency Rules
- Strictly follow [01-design-tokens.md](../01-design-tokens.md): Tailwind v4 theme tokens, `[data-space]` accents, `--z-*` layers, relative typography/spacing/radius scales (`rounded-md` small controls, `rounded-lg` menus/cards, `rounded-xl`/`rounded-t-2xl` overlays), and `tabular-nums` for counts/timers.
- **Forbidden:** `antd`, native `<select>`, and new ad-hoc `createPortal` modals. Reuse `ResponsiveOverlay`, Radix Popover/Dropdown, `WorkCompactSelect`, `ClickUpDateRangePicker`, and `useWorkPopoverDismiss`.
- **Mobile-first (`< md` / `useIsMobile(768)`):**
  - View tabs scroll horizontally cleanly without wrapping.
  - Collapse dense toolbar into `Search` + `Filter` + `View Options` triggers opening a Vaul Bottom Sheet (`ResponsiveOverlay`), with `min-h-11 min-w-11` tap targets, `dvh`, and `env(safe-area-inset-bottom)`.
  - Transform multi-column List rows into compact stacked mobile cards (Title, Status, Due date, compact Assignee/Priority indicators; hide secondary columns automatically — zero horizontal table scroll).
  - **Table view (`< md`):** keep `Task Name` column sticky at inline-start with smooth horizontal scroll **or** offer a compact stacked card view toggle; touch targets `min-h-11`.
  - **Board view (`< md`):** horizontal scroll-snap columns (wide single-column peek) instead of squeezed columns; collapsed columns render as compact horizontal chips/accordions (NOT rotated vertical rails); touch targets `min-h-11 min-w-11` with collapse / `...` / card quick actions always visible (no hover-only controls); always provide a tap-based status/group move option alongside drag-and-drop so touch scrolling isn't blocked.
  - Transform nested desktop panels (`Customize view` → `Layout options`, `Filter` field picker) into drill-down steps with a Back button inside the same Bottom Sheet.
  - Preserve `/work` LTR vs app RTL using logical CSS (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) and `dir="auto"` for user titles/descriptions.

### Existing UI Inconsistencies to Clean Up During Implementation
- **Raw `localStorage` vs `workspaceStorage`:** `WorkClickUpWorkspace.tsx` and `WorkKanbanView.tsx` store view prefs in raw `localStorage` — migrate to account-scoped `workspaceStorage` (`src/db/workspaceScope.ts`) so multi-account logins do not leak settings.
- **Hardcoded grid & ad-hoc menus in `WorkListView.tsx`:** replace rigid pixel column track widths (`md:grid-cols-[84px_122px_118px_132px]`) and parent-`onClick` status/priority dropdowns with responsive flexible columns + Radix Popover / `useWorkPopoverDismiss`.
- **Hover-only row actions in `WorkListView.tsx`:** favorite star, focus play, subtask expand, and subtask delete are hover-only — make reachable on touch (`min-h-11 min-w-11` or mobile card action menu).
- **Language / input drift:** standardize mixed Arabic/English toolbar labels; retire legacy native `<select>` in `WorkFocusView.tsx:150` (tracked in Spec 01 Phase 0).

---

## 5. Data Layer, Free Tier & Performance Check
- **Zero new Supabase tables or columns:** all List/Board view configs stay in `workspaceStorage`. Keep existing `calendar_view_configs` and `gantt_view_configs` untouched; do NOT add a `list_view_configs` table or bloat `read_sync_snapshot()`.
- **Zero DB queries on toolbar interactions:** filtering, search, grouping, sorting, `Subtasks` mode, `Closed` toggles, and `Me Mode` run strictly in memoized client selectors over local Dexie `tasks` + in-memory `sharedBundles`.
- **Virtualization:** `@tanstack/react-virtual` is already installed — enable row virtualization when visible groups grow large (e.g. >150–200 rows) to keep mobile scrolling smooth.
- **Storage / Realtime safety:** List-level attachments stay out of scope; `Share this List` remains gated by Spec 01 Phase 0 Realtime/query hardening.
