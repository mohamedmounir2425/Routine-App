# Project Context (LifeOS / Routine App v2)

> Concise snapshot of the current architecture for safe, mobile-first, Supabase Free Tier–aware feature planning. No fluff — update when schema or core layout changes.

## Tech Stack & Tooling
- **Core:** React 18.3.1, TypeScript ~5.6.2, Vite 6.0.1 (`vite-plugin-pwa`), React Router v7.18.3.
- **Styling & Motion:** Tailwind CSS v4.3.3 (`@tailwindcss/vite`, `@custom-variant dark`), Framer Motion 15, `sonner` toasts, `lucide-react` + `@phosphor-icons/react`.
- **UI Libraries:** Radix UI (`dialog`, `dropdown-menu`, `popover`, `tabs`, `context-menu`, `progress`, `slot`), Vaul 1.1.2 (mobile drawers/sheets), Ant Design v6.6.8 (`antd` — legacy/coexisting).
- **Specialized:** `@dnd-kit`, Recharts, `@tanstack/react-virtual`, `@xyflow/react`, `adhan` (prayer times).
- **Data & Sync:** Dexie 4.4.5 (IndexedDB), `@supabase/supabase-js` 2.115.0.
- **Quality & Boundaries:** `scripts/check-boundaries.mjs` (519 source files; isolates spaces and restricts `*.tokens.css` to `--*` custom properties only). Note on Windows PowerShell: run via `npm.cmd` / `npx.cmd`.

## Layout & Routing (`src/App.tsx`)
- Lazy-loaded routes: `/today`, `/spaces`, `/worship/*`, `/health/*`, `/work/*`, `/home/*`, `/plans/*`, `/finance/*`, `/marsa/*`, `/calendar`, `/progress`, `/settings` (`/` redirects to `/today`).
- **Desktop (`>= md`):** Persistent top `Navbar` + `SpaceContextBar` (hidden on `/work`).
- **Mobile (`< md`):** `Navbar` hidden on Home/Plans/Finance/Marsa; bottom navigation via `MobileDock` / `BottomNavBar`.
- **Full-bleed routes:** `/marsa` and `/work` bypass standard container padding.
- **Feature directories (`src/features/`):** `finance`, `health`, `home`, `marsa`, `plans`, `progress`, `settings`, `spaces`, `today`, `work`, `worship`.

## Reusable UI Components
- **Primitives (`src/components/ui/`):** `AmbientPattern`, `BottomNavBar`, `MotionPrimitives`, `ResponsiveOverlay` (+ `ConfirmOverlay`), `badge`, `button`, `card`, `date-picker`, `dialog`, `drawer` (vaul), `dropdown-menu`, `form-primitives` (`FormSelectPicker`, `FormSegmentedControl`, `FormFocusSection`, `FormSummaryPill`, `FormSectionLauncher`), `input`, `popover`, `sheet`, `skeleton`, `sonner`, `tabs`, `textarea`.
- **Layout (`src/components/layout/`):** `SpaceContextBar`, `SpaceShell`.
- **Shared Cross-Space Views:** `ClickUpCalendar`, `ClickUpGantt`, `ExecutionQueuePanel`, `MobileDock`.
- **Work ClickUp 3.0 Primitives:** `WorkCompactSelect` (vertical searchable dropdown), `ClickUpDateRangePicker` (unified start/due range + presets), `useWorkPopoverDismiss` (capture-phase outside click + `Escape`).

## Known Visual & Component Inconsistencies
- **Dual UI libraries:** `antd` v6 (`Navbar` Popover, `UIProvider`) coexists with Radix UI primitives.
- **Overlapping overlay/picker patterns:** Work uses custom `createPortal` LTR compact modals/menus; consumer spaces use `ResponsiveOverlay` with airy RTL sizing.
- **Picker divergence:** `FormSelectPicker` wraps options as pills, whereas `WorkCompactSelect` uses single-line searchable vertical rows.
- **Native input exception:** `src/features/work/focus/WorkFocusView.tsx:150` still uses a native `<select>` (project rule is zero native HTML form inputs).

## Data Layer & Local Caching
- **IndexedDB (Dexie v20, `src/db/database.ts`):** 44 tables total (41 included in `BACKUP_TABLES`), isolated per user/workspace (`LifeOS_user_<uid>_v1`).
- **Sync Engine (`src/db/versionedSync.ts`):** Versioned CAS 3-way sync via `apply_sync_mutation` and `read_sync_snapshot` RPCs covering **36 tables**, backed by local `pendingSync`, `syncBaselines`, and `syncConflicts`.
- **Client Storage (`localStorage` / `workspaceStorage`):** UI preferences, sidebar/panel collapse state, active focus timer, and Work task comments/activity (`work_task_activity_v1`).

## Supabase Schema Map (24 Local Migrations)
- **Core / Global:** `profiles`, `life_tasks`, `projects`, `day_plans`, `calendar_view_configs`, `gantt_view_configs`, `share_grants`, `sync_entity_versions`, `collab_notifications`.
- **Health (`/health`):** `workout_logs`, `custom_routines`, `weekly_schedule`, `workout_schedules`, `health_records`. *(Seeded `exercises` and default `routines` are local-only.)*
- **Worship (`/worship`):** `azkar_logs`, `worship_settings`, `prayer_daily_logs`, `worship_seasons`, `wird_targets`, `wird_logs`, `quran_hifz_tracker`, `quran_logs`, `learning_items`, `learning_logs`.
- **Home (`/home`):** `recipes` (+ public `recipe-images` Storage bucket), `household_items`, `inventory_items`, `shopping_items`, `stock_receipts`, plus shared `projects`/`life_tasks` (`space_id = 'home'`).
- **Plans (`/plans`):** `plans`, `plan_milestones`, plus linked `life_tasks`.
- **Work (`/work`):** `workstreams`, `work_folders`, `projects` (`space_id = 'work'`), `life_tasks` (`space_id = 'work'`, JSONB `subtasks`/`checklists`/`attachments`), plus private `task-attachments` Storage bucket (client-compressed WebP/JPEG, capped size, cached signed URLs). *(Work comments/activity in `work_task_activity_v1` are `localStorage`-only.)*
- **Finance (`/finance`):** `finance_profiles`, `finance_commitments`, `finance_vaults`, `finance_wishlist`, `finance_transactions`.
- **Local-Only (NO Supabase tables):**
  - **Marsa (`/marsa`):** `marsaVaultItems`, `marsaRestSessions`, `marsaGoodDayLetters`, `marsaPreferences`.
  - **Work task comments/activity:** `work_task_activity_v1` (`localStorage`).
  - **Health seed data:** default `exercises` and `routines`.
- **Computed / Aggregated Views (no dedicated tables):** `/today`, `/progress`, `/spaces`, `/calendar`.

### Pending Local Migrations (not yet applied remotely)
- `supabase/migrations/20261229010000_work_clickup_favorites_and_project_archive.sql`
- `supabase/migrations/20261229020000_work_folders_space_settings_and_sharing_rls.sql`
- `supabase/migrations/20261229030000_work_checklists_and_task_attachments.sql`

## Auth, RLS & Privacy Model
- **Auth:** Supabase Auth (persisted in `localStorage`).
- **Default RLS:** Strictly owner-scoped (`user_id = auth.uid()`).
- **Sharing:** Entity-level via `share_grants` ONLY for `home`, `plans`, and `work`.
- **Privacy Guard:** `share_grants_privacy_guard` explicitly blocks sharing on `health`, `worship`, `finance`, and `today`.
- **Isolation:** Shared partner records stay strictly in React memory (`externalData`) and are never written into local Dexie.

## Supabase Free Tier Efficiency Notes & Hotspots
- **Realtime:** 3 channels (`homeRealtimeService.ts`, `plansSharingService.ts`, `workSharingService.ts`) with 8 `postgres_changes` listeners. **Hotspot:** `workSharingService.ts` listens on 5 tables (3 unfiltered) and fires 4+ unthrottled `select('*')` refetches per event — add debouncing, column projections, and scoped filters.
- **Unbounded Queries / Full Snapshots:** `read_sync_snapshot()` pulls all 36 tables in one JSONB payload. `workSharingService.ts` and `plansSharingService.ts` use `select('*')` without `.limit()` or explicit column lists.
- **Storage (1 GB / egress limits):**
  - `task-attachments` compresses images client-side and deletes objects on client delete, **but** server-side delete cascades in `apply_sync_mutation` (`projects`/`life_tasks`) do not clean up Storage objects (orphan risk).
  - `recipe-images` serves public URLs via `getPublicUrl` (egress/cache risk vs. signed/versioned assets).
- **Polling:** None found for Supabase (all `setInterval` timers are local UI/Dexie clocks).
- **Existing Docs:** `docs/` also contains `architecture/`, `design/`, `lifeOS-upgrade/`, `v2-blueprint/`, and standalone guides; future short feature specs live in `docs/specs/`.
- **Mandatory QA Protocol:** Run the read-only QA & Design Reviewer checklist in [02-qa-review-checklist.md](./02-qa-review-checklist.md) after every implementation phase.
