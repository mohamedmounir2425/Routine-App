# Spec 01 — Sidebar Hierarchy, Context Menus & Quick Create

> References: [00-project-context.md](../00-project-context.md) · [01-design-tokens.md](../01-design-tokens.md).  
> Status: **Locked spec** (personal + small work-team scope; no application code or migrations modified/applied yet).

## Phase 0 — Mandatory Prerequisites (Complete Before Broad Sharing Rollout or New UI Work)
- [x] **Harden `src/features/work/sharing/workSharingService.ts`:** lazy owner-scoped Realtime channels (filtered to `currentUserId` + accepted `ownerIds`), debounced refetches (`800ms`), in-flight coalescing, explicit column projections (zero `select('*')`), `.in('user_id', ownerIds)`, and `.limit()` caps.
- [x] **Fix `duplicateProject` (`src/db/projectQueries.ts`) & `handleDuplicateTask`:** strip `attachments: []` and `isFavorite: false` on cloned tasks, batch local writes via `db.tasks.bulkPut`, cap at `50` tasks with `onTruncated` toast, and sync in chunks of 5 with a single `getSession()`.
- [x] **Orphan Storage cleanup helper & plan (`src/db/taskAttachmentStorage.ts`):** added `collectTaskAttachmentPaths()` + dry-run-default `reconcileOrphanTaskAttachments()` (empty-active-set safety guard) and documented the 3-layer cleanup strategy (client pre-delete collection + periodic owner reconciliation + future server Edge Function).
- [ ] **Consolidate overlays & selects in touched Work files:** replaced native `<select>` in `src/features/work/focus/WorkFocusView.tsx:150` with RTL-aware `WorkCompactSelect` (logical CSS + `min-h-11` touch rows). Remaining: retire legacy `src/components/common/Modal.tsx`, `src/features/work/projects/ProjectHubModal.tsx:418` native `<select>`, and ad-hoc `createPortal` modals gradually as those files are touched in subsequent phases.

---

## 1. Context & Hierarchy Mapping
- **Scope lock:** the ClickUp-style Spaces / Folders / Lists hierarchy lives **strictly inside `/work`** (`src/features/work/workspace/`). Do NOT expand it into a global rail replacing app-level navigation for `/health`, `/worship`, `/finance`, `/home`, or breaking `check-boundaries.mjs`. Global app navigation remains strictly in `src/components/layout/`.
- **Top-level `/spaces`** (`src/config/spacesConfig.ts` — `LIFE_SPACES_CONFIG`): computed view over the 7 Life Spaces (`worship`, `health`, `work`, `home`, `plans`, `finance`, `marsa`).
- **`/work` ClickUp hierarchy** (DB entities): `workstreams` (Space) → optional `work_folders` (flat **1-level** Folder) → `projects` with `space_id = 'work'` (List) → `life_tasks` (Task) → `subtasks` (embedded JSONB).
- **`/home` overlap:** shares `projects` and `life_tasks` tables (`space_id = 'home'`) and `share_grants` (`user_space_id = 'home'`). Any `/work` hierarchy query or RLS policy MUST scope to `space_id = 'work'` and `user_space_id IS NULL`.
- **Privacy boundary:** `share_grants_privacy_guard` blocks sharing on `health`, `worship`, `finance`, and `today`. Shared partner records stay in React memory (`externalData`) and are never written to local Dexie.

---

## 2. Functional Scope — Core MVP

### Navigation Shell (`/work` Only)
- **Work-scoped rail + collapsible Spaces panel:** toggle shortcut `Ctrl+\`, desktop tooltip showing shortcut hint; keep desktop collapse state (`isOpen`) strictly separate from mobile drawer state (`isMobileOpen`).
- **Inline client-side search (`Search sidebar...`):** clear button; filters local Dexie / React state only (**0 Supabase calls**).
- **`All Tasks` aggregate row:** top-level scope showing combined task count across visible spaces/lists.
- **Header & footer triggers:** `+` quick-create trigger, `+ New Space` CTA, and sidebar `...` menu containing:
  - `Create Space`
  - `Manage Spaces` (list/visibility management view)
  - `Show all Spaces` toggle (temporarily overrides hidden spaces)
  - `Show archived` toggle (queries already accept `includeArchived`)

### Space Row (`workstreams`) & `...` Menu
- Expand/collapse tree (persisted locally in `work_clickup_collapsed_ws_v1`).
- `Favorite` (pin to `Sidebar` or `Top` — `is_favorite` in DB, pin placement stored in `workspaceStorage`).
- `Rename` (inline edit, `dir="auto"`).
- `Copy link` (`/work?workstream=<id>` with toast feedback).
- `Create new`: `List`, `Folder` (existing entity types only).
- `Color & Icon` picker: icon grid + theme color swatches (`WORKSTREAM_ICONS` / `WORKSTREAM_SWATCHES`); no image uploads.
- `Task statuses`: display/link to the existing 5 standard statuses (`TODO` | `IN_PROGRESS` | `WAITING` | `IN_REVIEW` | `DONE`).
- `Tags`: client-derived distinct tags from local tasks (no separate tag or color table).
- `Hide Space`: local UI pref (`hiddenWorkstreamIds` in `workspaceStorage`) keeping full data/access intact.
- `Duplicate`, `Archive`, `Delete` (with `ConfirmOverlay` confirmation).
- `Sharing & Permissions` CTA: wired to existing `share_grants` (`workstream_id`) RLS **only after Phase 0 fixes**.

### Folder Row (`work_folders` — Flat 1-Level Only) & `...` / `+` Menu
- `Create inside`: `List` (flat 1-level only; no nested subfolders).
- `Favorite`, `Rename` (inline, `dir="auto"`), `Copy link`.
- `Folder color` swatches.
- `Move`: searchable destination Space picker (`WorkCompactSelect`).
- `Duplicate`, `Archive`, `Delete` (unlinks child projects to `folder_id = null`, matching migration `20261229020000`).
- `Sharing`: wired to `share_grants` (`folder_id`) **only after Phase 0 fixes**.

### List Row (`projects`, `space_id = 'work'`) & `...` Menu
- Task count badge (`tabular-nums`).
- `Favorite`, `Rename` (inline, `dir="auto"`), `Copy link` (`/work?project=<id>`).
- `Color & Icon` picker.
- `List Info`: summary of description, dates, and existing Project Hub dev context links.
- `Move`: searchable Space / Folder destination picker (`WorkCompactSelect`).
- `Duplicate`: empty or with tasks (**MUST strip `attachments: []` on cloned tasks** — Phase 0).
- `Archive`, `Delete` (with confirmation and attachment cleanup note).
- `Sharing`: wired to `share_grants` (`project_id`) **only after Phase 0 fixes**.

### Quick Create (`+` Dropdown) & Modals
- **Quick Create menu:** `Task` (desktop hint `Alt+T`), `List`, `Space`, plus lightweight local JSON `Templates` shortcut; skip AI prompt bar.
- **Create List modal:** optional category/preset pills, required `Name` (`dir="auto"`), searchable Space/Folder location dropdown (`WorkCompactSelect`), `Templates` button, `Create` CTA.
- **Create Task modal:**
  - Keep **Task** tab only (skip `Doc`, `Reminder`, `Whiteboard`, `Dashboard` tabs and AI description button).
  - List selector.
  - Title (`dir="auto"`, optional `/` inline command note for quick metadata shortcuts).
  - Description (`dir="auto"`, skip AI button).
  - Quick metadata pills: `Status`, `Assignee` (`Me` + accepted `share_grants` collaborators), `Due date` (`ClickUpDateRangePicker`), `Priority`, `Tags`, `More`.
  - Optional existing fields trigger (estimate, scheduled time, recurrence — no custom fields engine).
  - `Templates` button + `Create Task` split action (`Create` / `Create & add another`).
  - **Attachment rule:** never copy `attachments[]` paths across tasks/templates.

---

## 3. Out of Scope / Not Planned
### Permanently Out of Scope / Not Planned
- **Subfolders / nested folders** (`parent_folder_id` + recursive RLS) — keep flat 1-level `work_folders`.

### Deferred / Out of Scope (Avoid Bloating `read_sync_snapshot()` & Mobile UI)
- **Task Types** (`projects.default_task_type`, `life_tasks.task_type`).
- **Custom Fields** engine / EAV tables.
- **Custom Statuses** per List/Folder (use the 5 standard statuses).
- **Custom Tag colors** / tag management tables.
- **Space / Folder / List image uploads** (including 20MB raw uploads — use icons + swatches).
- **Work Schedule / public holidays** calendar editor.
- AI text / task / list generation and AI prompt bar.
- External Imports (Jira, Notion, Trello, Asana, Confluence, Monday, Slack, Todoist, Wrike, spreadsheets/docs).
- Email to List, Automations engine, Sprint Subfolders / Sprint conversion.
- Whiteboards, Sheets, Artifacts, Docs, and Forms builders.
- Full Templates sync engine across thousands of tasks (lightweight local JSON presets only).

---

## 4. Responsive & Visual Rules (Mobile-First, Relative Tokens)
- Follow [01-design-tokens.md](../01-design-tokens.md) strictly:
  - Tailwind v4 theme tokens (`bg-surface`, `bg-surface-elevated`, `bg-subtle`, `border-subtle`, `border-default`, `text-primary`, `text-secondary`, `text-muted`).
  - `[data-space]` accents and `--z-*` layers (`--z-nav`, `--z-overlay`, `--z-modal`, `--z-popover`).
  - Relative typography & spacing scales with `tabular-nums` on counts/badges.
  - Radius scale: `rounded-md` (small controls/buttons/inputs), `rounded-lg` (cards/menus/dropdowns), `rounded-xl` (desktop modals) / `rounded-t-2xl` (mobile bottom sheets).
- **Forbidden UI patterns:** no `antd`, no new ad-hoc `createPortal` modals, zero native HTML `<select>` / unstyled `<input>` popups.
- **Modal & Menu Unification (single shared family):**
  - Consolidate legacy `src/components/common/Modal.tsx` (in `WorkTaskModal.tsx`) and ad-hoc `createPortal` modals (`WorkProjectModal`, `WorkFolderModal`, `WorkstreamModal`, `WorkShareModal`) onto `ResponsiveOverlay` / `ConfirmOverlay` with `dir={workspaceDir}` and compact Work `desktopClassName` / `bodyClassName`.
  - Upgrade `WorkSidebarMenus.tsx` `FloatingMenu` to use `useWorkPopoverDismiss` (capture-phase `pointerdown` + `Escape`) or Radix Popover/Dropdown on desktop.
- **Mobile-first (`< md` / `useIsMobile(768)`):**
  - Sidebar becomes a toggleable/swipeable Drawer / Vaul sheet launched from `MobileDock` / `BottomNavBar` / header (never squeezes main content); auto-closes on selection on mobile only.
  - Touch actions (`...`, `+`) must always be reachable on touch with `min-h-11 min-w-11` targets (never hover-only).
  - Nested desktop hover flyouts (`Create new >`, `Favorite >`, `Move >`, `Folder color >`) transform into single-sheet **drill-down steps with a Back button** or inline accordions inside a Bottom Sheet — never cascading nested popovers.
  - Viewport & directionality: use `dvh`, `env(safe-area-inset-bottom)`, logical CSS (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`), and `dir="auto"` on all user-entered names, titles, descriptions, and inputs so both RTL app default and `/work` LTR stay clean.

---

## 5. Architecture & Boundary Constraints (`scripts/check-boundaries.mjs`)
- Keep the entire ClickUp-style Spaces/Folders/Lists hierarchy inside `src/features/work/workspace/`.
- Keep any global app navigation strictly in `src/components/layout/` reading `src/config/spacesConfig.ts` + public entries (`public.ts` / `ui.ts`) — do NOT replace app-level navigation for `/health`, `/worship`, `/finance`, or `/home`.
- Domain spaces (`work`, `home`, `worship`, `health`, `plans`, `finance`, `marsa`) must NOT import peer domain spaces or aggregators (`today`, `progress`).
- `src/shared/*` must NOT import `src/features`, `src/app`, `src/db`, `src/lib`, `src/context`, or `src/components`.
- Feature `index.ts` route entries may only be mounted by `src/App.tsx`; any new stylesheet must end in `*.tokens.css` declaring `--*` custom properties only (no `@apply`).

---

## 6. Data Layer & Supabase Safety Analysis

### Core MVP → Schema & Free Tier Cost Map

| Core MVP Item | Existing in Dexie v20 / Local Migrations | Status | Free Tier Cost |
|---|---|---|---|
| **Space (`workstreams`)** CRUD, `color`, `icon`, `description`, `default_permission`, `is_private`, `is_favorite`, `is_archived`, `sort_order` | `workstreams` table + `20261229010000` & `20261229020000` *(unapplied remotely)* | Ready | **Low** |
| **Folder (`work_folders`)** flat 1-level CRUD, `workstream_id`, `color`, `icon`, `is_favorite`, `is_private`, `is_archived`, `sort_order` | `work_folders` table + `20261229020000` *(unapplied remotely)* | Ready | **Low** |
| **List (`projects`, `space_id='work'`)** CRUD, `workstream_id`, `folder_id`, `color`, `icon`, `is_favorite`, `is_archived`, dates, Hub fields | `projects` table + `20261229010000` & `20261229020000` *(unapplied remotely)* | Ready | **Low** |
| **Task (`life_tasks`, `space_id='work'`)** CRUD, `status`, `priority`, dates, `tags`, `assigned_user_id`, `subtasks`, `checklists`, `attachments`, `is_favorite`, `is_archived` | `life_tasks` table + `20261229030000` *(unapplied remotely)* | Ready | **Low** (Attachments: **Medium**) |
| **UI-only state:** `Ctrl+\` collapse, tree expand (`work_clickup_collapsed_ws_v1`), local search, `Show all Spaces`, `Show archived`, `Hide Space`, Favorite pin position (`Sidebar`/`Top`), local JSON templates | `workspaceStorage` (zero DB changes) | UI-only | **Low** (0 calls) |
| **Duplicate List/Folder/Space** | Existing `duplicateWorkstream`, `duplicateWorkFolder`, `duplicateProject` | Phase 0 fix | **Medium–High** (until fixed) |
| **Sharing & Permissions** (`workstream_id`, `folder_id`, `project_id`) | `share_grants` + `has_work_share_access()` in `20261229020000` *(unapplied remotely)* | Phase 0 fix | **High** (until fixed) |

### Locked Minimal Schema Strategy (do NOT apply yet)
1. **When implementation starts, apply ONLY the 3 existing local Work migrations in order — ZERO new tables and ZERO new columns:**
   - `supabase/migrations/20261229010000_work_clickup_favorites_and_project_archive.sql`
   - `supabase/migrations/20261229020000_work_folders_space_settings_and_sharing_rls.sql`
   - `supabase/migrations/20261229030000_work_checklists_and_task_attachments.sql`
2. **Keep all UI preferences in `workspaceStorage`:** `Ctrl+\` collapse, local search, `Hide Space`, `Show all Spaces`, `Show archived`, `Favorites` pin position (`Sidebar` vs `Top`), and local JSON presets.
3. **Protect `read_sync_snapshot()`:** keeping the schema capped at these 36 tables prevents snapshot payload bloat on the Supabase Free Tier.

### Free Tier Hotspots Reference
- **`workSharingService.ts:505-539`:** 5 Realtime listeners (3 unfiltered: `share_grants`, `workstreams`, `work_folders`) triggering 6+ unthrottled `select('*')` queries without `.limit()` — addressed in Phase 0.
- **`projectQueries.ts:210-226` (`duplicateProject`):** sequential `await saveTask()` RPC burst and copied `attachments` path references — addressed in Phase 0.
- **`workstreamQueries.ts` / `workFolderQueries.ts` deletes:** sequential child sync RPCs despite server-side cascade; server-side delete cascades do NOT remove `task-attachments` Storage objects (orphan risk — addressed in Phase 0).
