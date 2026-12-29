# Spec 03 — Task Detail Modal, Subtasks, Checklists & Activity

> References: [00-project-context.md](../00-project-context.md) · [01-design-tokens.md](../01-design-tokens.md) · [01-sidebar-hierarchy.md](./01-sidebar-hierarchy.md) · [02-views.md](./02-views.md).  
> Status: **Draft spec** (personal + small team scope; no application code or migrations modified/applied yet).  
> Prerequisite: `Share` / `Sharing & Permissions` and `Attachments` remain gated by **Phase 0 prerequisites** in [01-sidebar-hierarchy.md](./01-sidebar-hierarchy.md).

---

## 1. `life_tasks` Schema Audit (Existing vs. Missing)

- **Already supported (`life_tasks` in Dexie v20 + `src/db/cloudMappers.ts` + local migrations up to `20261229030000`):**
  - **Time tracking:** `estimated_minutes`, `actual_minutes`, `focus_sessions` (JSONB array). Live timer runs client-side in `focusEngine` and writes once on Stop / Pause / Complete.
  - **Dates & recurrence:** `start_date`, `due_date`, `scheduled_time`, `start_at`, `end_at`, `is_all_day`, `deadline_at`, `is_recurring`, `recurrence_rule` (`daily` | `weekdays` | `weekly`), `recurring_completion_dates`.
  - **Dependencies:** `depends_on_task_ids` (`text[]`) — derives both `Waiting on` and `Blocking` symmetrically (`getBlockedByCount` / `getBlockingTasks`) with zero extra tables.
  - **Subtasks & Checklists:** `subtasks` JSONB (includes `priority`, `startDate`, `dueDate`, `dependsOnIds`) and `checklists` JSONB (`20261229030000`; optional single `assignedUserId` per checklist item fits inside JSONB with zero SQL changes).
  - **Attachments:** `attachments` JSONB metadata + private `task-attachments` bucket (5 MB cap, Canvas WebP/JPEG compression, cached signed URLs; gated by Spec 01 Phase 0 orphan cleanup).
  - **Assignee:** **single** `assigned_user_id` (`uuid`) + `completed_by_user_id`.
  - **Core metadata:** `status` (5 statuses), `priority`, `tags` (`text[]`), `is_favorite`, `is_archived`, `board_order`, `waiting_context`.
- **Missing (keep lightweight / defer — ZERO new DB columns for MVP):**
  - **Multiple assignees:** `assigned_user_id` is singular → MVP uses a single Assignee picker matching schema.
  - **Generic non-blocking `Relationships` / linked docs:** keep `Dependencies` via `depends_on_task_ids`; defer arbitrary link tables.
  - **Synced `Comments` & `Activity`:** `work_task_activity_v1` is currently bare `localStorage` (80 entries/task cap).
  - **Dedicated Watchers table:** derive optional lightweight count from owner + assignee + accepted share collaborators (**0 extra queries**).

---

## 2. Core MVP — Shell, Main Pane & Right Pane

### Shell & Layout Switcher
- **3 desktop layouts** persisted in account-scoped `workspaceStorage`: `Modal`, `Full screen`, `Sidebar` drawer (+ optional collapsible start-side Subtasks tree rail on desktop).
- **Header:** clickable breadcrumb (`Space / Folder / List`), prev/next task navigation (`↑ ↓`), `Favorite`, `Share` (gated by Spec 01 Phase 0), layout switcher, and `...` actions menu:
  - Top segmented quick-action strip: `Copy link | Copy ID | New tab`
  - Actions: `Favorite`, `Rename`, `Move`, `Duplicate` (**MUST strip `attachments: []`**), `Convert to subtask` (moves task into target parent's `subtasks[]` JSONB and deletes/archives source; warn/strip attachments), `Archive`, `Delete`, and bottom `Sharing & Permissions` action.
- **Unification task:** migrate `TaskDetailDrawer.tsx` from raw `localStorage` + ad-hoc `createPortal` to `workspaceStorage` + `ResponsiveOverlay` / unified modal shell (no `antd`, no new ad-hoc portals).

### Main Pane
- **Editable Task Title** (`dir="auto"`, borderless at rest with hover tint and focus border).
- **Compact 2-column Metadata Grid** (muted icon + label at inline-start, interactive pill/value at inline-end; popovers follow [01-design-tokens.md](../01-design-tokens.md)):
  - `Status` (grouped `Not started` / `Active` / `Closed` popover)
  - `Dates` (start/due + optional time + recurring via `ClickUpDateRangePicker` mapped to existing `life_tasks` columns)
  - `Track time` (`estimated_minutes` + `focus_sessions` / `actual_minutes`; live timer runs client-side and persists once on Stop/Save)
  - `Assignee` (single `assigned_user_id` picker matching current schema)
  - `Priority` (semantic colored flags + optional desktop `Ctrl1`–`Ctrl4` shortcut hints)
  - `Tags` (Tags popover with top selected-chips bar + `x` dismiss + searchable list)
- **Description editor** (`dir="auto"`) with lightweight block / `/` slash menu: `Text`, `Heading`, `Bulleted / Numbered list`, `Toggle`, `Checklist` **ONLY** — zero AI, whiteboard, or sync blocks.
- **`Subtasks` collapsible section:** open count + slim progress bar, `Sort` / expand / `+`, row drag handle, status dot, checkbox, hover/touch quick actions, inline `+ Add Task`.
- **`Checklists` collapsible section:** bordered cards (`title` inline editable + `0 of 0` counter), `+ Add item` with optional single assignee (reuses `checklists` JSONB from `20261229030000`).
- **`Attachments` section:** reuse private `task-attachments` bucket with client-side compression and 5 MB cap (gated by Spec 01 Phase 0 orphan cleanup); supports browse, drag & drop, and `Ctrl+V` paste.
- **`Dependencies` section:** reuse `depends_on_task_ids` for `Blocking` / `Waiting on` (defer arbitrary non-blocking `Relationships`).

### Right Pane (`Comments` / `Activity`)
- Narrow collapsible icon rail (`Collapse`, `Comments`, `Activity`, `Focus` sessions; collapse state persisted in `workspaceStorage`).
- Header with `Created date`, inline search, filter, and optional derived watchers count.
- Centered date divider pills on hairline rules (`Today`, `Yesterday`, formatted date) and compact entries with relative timestamps.
- Bottom composer with `Comment | Post` toggle and lightweight attach / `@` mention / `#` task link / emoji triggers.

---

## 3. Free Tier Guardrail — `Comments` & `Activity` Storage Strategy
- **`Activity` (`event` entries):** Keep **100% local-only**, migrating bare `localStorage` (`work_task_activity_v1`) to account-scoped `workspaceStorage` (keep 80-entry/task cap). Avoids noisy write IOPS and `read_sync_snapshot()` bloat.
- **`Comments` (`note` entries):**
  - **Solo / MVP default:** keep in account-scoped `workspaceStorage` (**0 Supabase calls**).
  - **Shared-team upgrade (Phase 2+ only when needed):** add a dedicated `task_comments` table **explicitly EXCLUDED from `read_sync_snapshot()` and `apply_sync_mutation()`**, fetched **lazily on task modal open** with pagination (`.order('created_at', { ascending: false }).limit(30)`), and **ZERO unfiltered/global Realtime** (refetch on open/focus, or use a task-ID-filtered subscription only while the modal is open on a shared task).

---

## 4. Responsive Rules (Mobile `< md` / `useIsMobile(768)`)
- Always open as a full-height `ResponsiveOverlay` / sheet (`dvh`, `env(safe-area-inset-bottom)`) with top tabs **`Details` | `Subtasks` | `Comments`** instead of cramped side-by-side columns.
- Convert every popover (Status, Assignee, Priority, Tags, Date range, `...` menu) into a Vaul Bottom Sheet with Back-button drill-down for nested actions.
- Touch targets `min-h-11 min-w-11`; logical CSS (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) and `dir="auto"` for user-entered titles, descriptions, and comments.

---

## 5. Out of Scope / Not Planned
- All AI features (`Ask Brain²`, `Suggest`, `Assign / Prioritize with AI`, `Agents`).
- `Add fields` / Dynamic Custom Fields, `Merge`, `Task Type`.
- Full `Description history` diffing, `Add comments via email`, `Record Clip / Voice`.
- `SyncUp`, `Automate`, `Create Whiteboard / Doc` from slash menu.
- Multi-assignee arrays (`assigned_user_ids`) and arbitrary non-blocking `Relationships` tables.
