# Today dashboard and reliability changes

## Run locally

Use `npm run dev` and open the URL Vite prints. The landing route redirects to `/today`.

Run `npm run build` for the TypeScript and production/PWA build. Run `npm test` for the Today, work time, focus and reliability scenarios. The runner uses Vite's TypeScript loader and fake-indexeddb; it never edits browser data or connects to a configured Supabase project.

## Today workflow

- Space cards filter the agenda across Worship, Health, Work, Home and Plans. The All spaces button clears the space selection.
- Search and status filters narrow the agenda. The completed filter expands completed items.
- Add and edit tasks in all five spaces from Today, with date, time, duration, priority, daily/weekday/weekly recurrence and an optional plan link. Plans can contain standalone tasks without requiring an existing goal.
- Health supports ordinary health tasks as well as a separate inline workout scheduler. A scheduled workout repeats on the current weekday; it is not a one-off appointment.
- Work/Home tasks can link a project from the same space. Health, Worship and Plans have dedicated task routes, while Work and Home retain their existing task screens. All read the same task records as Today.
- Reveal-on-save enables the chosen space and its task feed in the same local transaction as the task write. Future tasks remain saved for their scheduled day, with confirmation in Today. The space manager hides spaces without deleting records and keeps at least one enabled.
- Prayer completion, Quran page increments, project step completion and task completion are available in the feed. Workout and Azkar actions launch their existing players/views.
- The space tools panel links to the full domain tools for project, plan, worship and routine administration.
- Dexie mutations refresh the feed; the page also refreshes each minute and when returning to the tab. Visible save/load errors offer recovery instead of silent failure.
- Preferences can hide spaces or categories, and future-dated tasks will not appear until due. Search/status filters do not change the underlying records or the global daily progress totals.

## Health and Nutrition Redesign (Batch 1 & Batch 2)

- **Navigation**: Health reorganized into 4 primary tabs: `/health` (اليوم), `/health/plans` (خططي), `/health/exercises` (التمارين), `/health/nutrition` (التغذية), with secondary routes `/health/tasks` and `/health/progress`. Legacy routes `/exercises`, `/planner`, and `/stats` redirect seamlessly.
- **Simplified Plan Creation**: Users can create a plan by entering a name and selecting at least 1 exercise. No mandatory goals, dates, or complex structures required.
- **SessionExerciseItem**: Decoupled `itemId` from `exerciseId`. The same exercise can appear multiple times in a single session with independent configurations (mode: duration vs reps, sets, rest, hold seconds, sides, notes). Editing a plan never mutates catalog exercises or other plans.
- **Pre-Playback Missing Exercise Detection**: The player warns users if a plan contains deleted or unavailable exercises, offering options to edit the plan or continue with available exercises.
- **Unified Schedule & Independent Occurrences**:
  - `workoutSchedules` is the single source of truth. Legacy `weeklySchedule` entries migrate idempotently with deduplication and conflict reviews.
  - Distinguishes unscheduled days from planned rest days (`isRestDay: true`). Planned rest days and paused periods never count as missed workouts in adherence math.
  - Occurrences (`occ:${scheduleId}:${originalDate}[:${enrollmentId}]`) operate independently. Users can complete, postpone (`postponed` to a specific date without shifting the schedule), or skip (`skipped` with reason) individual sessions.
  - Ad-hoc workouts log as extra executions (`isAdHoc: true`) without prematurely completing scheduled occurrences unless explicitly chosen.
- **Plan Enrollment Lifecycle**: Supports start, pause (halts due sessions without accumulated debt), resume, restart (fresh cycle with preserved history), archive, and delete-with-history.
- **Personal Nutrition & Home Recipe Integration**:
  - Nutrition space at `/health/nutrition` supporting multiple plans with one active plan (`isActive: true`).
  - Supports dual modes: Meals mode (`meals`) and Written mode (`written`) with lossless mode switching.
  - Links meal slots to Home recipes via read-only `src/db/recipeAdapter.ts` with strict zero imports from `src/features/home`. Gracefully handles missing/deleted recipes with clear alerts and unlink/replace options.
  - Daily adherence tracking (`adhered`, `partial`, `not_adhered`) with in-place editing, 7-day adherence summary, and weight log (`kg` / `lb`).
  - Single compact Nutrition card on `/health` and `/today` when an active plan exists.
- **Database & Sync**:
  - Dexie version 11 adds `nutritionPlans`.
  - Supabase migration `20261114160000_add_nutrition_plans.sql` provides cloud persistence, version triggers, and RPC inclusion. Marked optional in sync entities for graceful offline-first durability.
- **Verification**:
  - 13 comprehensive acceptance test scenarios in `src/features/health/healthRedesign.test.ts` covering all redesign rules. All 208 test scenarios pass.
  - Space boundaries strictly verified via `scripts/check-boundaries.mjs` (0 violations).
  - TypeScript compilation and Vite production build succeed with zero errors.

## Data protection

Initialization now inserts missing built-in records transactionally instead of clearing custom data and schedules. Forced exercise refresh preserves favorites. Database loading failures show a retry view.

Backup format v3 contains all 12 portable database tables, including day plans, and supported local prayer, Quran, Tasbeeh, focus history and preference data. Authentication credentials, active focus runtime state and the account/device sync queue are excluded. Restore merges by record ID rather than deleting records absent from the file. It accepts legacy v1/v2 exports, restores exercises, validates datasets before writes and rolls back Dexie writes on failure. LocalStorage writes are compensated if the transaction fails; IndexedDB and localStorage cannot provide a single native cross-store transaction.

## Verification and remaining work

The test suite includes preservation of custom seed data, full backup round trips, invalid import rejection, legacy exercises, storage-write failure rollback, task time windows and agenda section completeness/uniqueness.

Browser verification was attempted but the local preview could not be reached, and the browser automation tool later became unavailable. Desktop/mobile layout, focus behavior and the full UI interaction flows still need visual acceptance testing.

This does not certify the entire app as production-ready. The original source lint backlog, large main bundle, full cloud sync error/conflict handling, account-switch isolation, backend row-level security and closed-app reminder delivery remain separate hardening work. Most existing domain labels remain Arabic; the redesigned dashboard header, controls, space tools and workout scheduler support the selected language.

## Reviewed JSON import

Settings now previews file version/date, record totals, new IDs and conflicts before import. The default keeps existing records/preferences; users can explicitly choose file values. Neither option deletes records absent from the file. Preview is a point-in-time comparison, not a timestamp-based conflict resolver.

Before every import, the current portable snapshot is saved under the non-exported localStorage key lifeos_pre_import_backup. Settings offers a download of that recovery file. Only the latest recovery snapshot is retained. If persistence fails (including quota), import stops before writing records. This snapshot is on the same device: download a separate copy for device loss protection. File selection is limited to 25 MiB.

To transfer manually: export JSON on the source device, transfer it privately, open Settings on the destination device, select the file, review conflicts and confirm. For an older phone copy, choose file values only after reviewing the summary. This workflow works locally without Supabase, does not initiate a cloud upload, and does not resolve cloud/account sync issues. Auth credentials and pending cloud operations are not transferred.

Verification adds preview-without-write, both conflict choices, safety snapshot exclusion/capture, and quota-failure protection scenarios. Visual mobile/device acceptance remains to be performed.

## Sync safety foundation (2026-11-01)

Dexie v7 adds the missing userId and account/entity queue indexes without changing portable backup v3. Required cloud tables are preflighted with ordered 500-row pages; a rejected table or invalid local write aborts the entire pull before/within one local transaction. Local edits during the read and remaining queued operations block pull. Bulk write errors propagate instead of being swallowed.

Queue squashing is transactional and account-scoped. Acknowledgement and retry updates compare the exact sent revision before deleting/updating it; failed operations remain counted and manual sync resets retry state. Delete intentions are retained even after offline creates. Flushes within the module are serialized, and queue payload ownership is checked before upload. This does not implement cross-tab network leases or server optimistic concurrency.

The account menu shows errors, pending totals and last-success time; idle/offline no longer means synced. Supabase APIs are not awaited inside auth state callbacks. Tests cover these data/queue protections using fake-indexeddb and a fake cloud transport; they do not connect to production.

No Supabase schema changes were applied in this foundation. Missing projects/plans/plan_milestones/workout_schedules now cause an explicit failure rather than a partial successful pull. Schema alignment, complete field mappers, local account isolation, conflict review, deletion propagation and real two-device acceptance remain required before relying on full mobile sync.

## Core cloud schema alignment (2026-11-01)

Applied migration 20261101101704_complete_core_sync_schema to LifeOS via Supabase MCP. The CLI created the migration locally; its filename was aligned to the server-recorded migration version. It includes a CREATE IF NOT EXISTS baseline for the six existing public tables, then additive fields and five new tables: projects, plans, plan_milestones, workout_schedules, day_plans. No application records were removed. New tables use authenticated ownership policies with USING/WITH CHECK, explicit grants and user indexes. Milestones reference the same user and plan; day plans are unique per user/date. The new-user trigger has a fixed search_path and client EXECUTE revoked.

Complete task/project/routine/Today mappers preserve source lineage, recurrence history, focus contexts, deadlines, development context, prescriptions and settings. Tasks use client_data_version=0 for legacy rows, preserving newer local metadata until upgraded by a complete v1 upload. Explicit nulls clear deleted fields. Individual saves now always queue before sending, including online saves. Today plans and profile preferences are queued on change; Today observes synced settings through Dexie. Portable backup version remains 3.

Verification: local fake-cloud round trips and fresh-device simulation, production/PWA build, TypeScript and focused lint. Read-only cloud metadata assertions are saved in supabase/tests/core_sync_metadata.sql. The attempted transactional two-user RLS fixture test did not execute because execute_sql confirmation expired; no claim of a real two-account/device acceptance test is made. Security Advisor now retains only the leaked-password-protection Auth setting warning; old-policy initplan performance warnings remain.

Remaining: local account isolation and guest ownership, optimistic server conflict resolution, tombstones/deletion propagation, complete dirty tracking for settings-independent routines/schedules and localStorage-only activities, and real mobile/laptop acceptance. The historical pre-migration schema is preserved separately from the updated current schema.

## Account-scoped local workspaces (2026-11-01)

Each authenticated account now has an immutable per-page RoutineDatabase name; Guest is separate. workspaceStorage scopes user preferences, prayer/Quran/Tasbeeh records, focus state/history, reminders, language/theme and safety backups. Supabase SDK session storage remains unwrapped. AuthProvider gates App until session/migration/initialization succeeds; identity changes suspend the old workspace and reload the page, including other tabs. Cloud operations verify the local scope and current SDK session before sending/applying data. A stale auth resolution or failed sign-out cannot reopen another account workspace.

Legacy RoutineAppDB is read dynamically without schema upgrade/deletion, archived before copying, and merged into Guest only. Unknown-ownership pending operations remain quarantined in the original and archive; they are never auto-uploaded. Settings offers the portable pre-separation backup for explicit reviewed import. The archive survives a failed namespace write and migration retries do not overwrite newer Guest data. JSON v3 exports add optional workspace metadata; imports cannot alter the active-account marker, and source mismatch is shown before confirmation.

Task focus is paused in its original workspace on account changes. The task and its pending upload are persisted atomically for the original owner; retrying cache cleanup deduplicates the session and preserves its original end time. Existing valid focus sessions still survive ordinary reloads. Corrected profile preference merge ordering so incoming Today settings are not shadowed by a local spread.

Verification uses fake-indexeddb to exercise two separate databases, scoped storage, stale-tab/session guards, legacy migration failure/retry, original database preservation, private backup contents and focus cleanup failure/retry. Auth/browser/mobile acceptance still remains; no new Supabase migration was needed. Optimistic cloud conflicts, multi-device deletion propagation and full dirty tracking remain separate work. See docs/architecture/account-workspaces.md.


Current protocol (2026-11-01): local schema v8. Versioned CAS writes, persistent deletion tombstones, durable offline-change detection and explicit local/cloud conflict choices in Settings are implemented. See sync-conflicts.md. Earlier remaining-work notes describe the preceding stage. Physical browser/mobile acceptance remains outstanding.
154 local scenarios passed. Real transactional Supabase integration passed with two temporary Auth identities and no persisted test accounts. Migration 20261101140907_versioned_sync_mutations.sql is applied. LocalStorage-only activities remain local plus JSON backup.

## Recipe library (2026-11-01)

Implemented /home/recipes with lazy-loaded warm responsive UI, Radix dialog, structured ingredient entry, multi-meal tags, search/all-ingredient filtering, favorites, quick/light filters, details and HTTPS image/YouTube links. Name-only saves are supported. Keyboard shortcuts and unsaved-change/delete confirmation included. Local v9 schema, JSON v3 backup compatibility and complete versioned cloud sync include recipes. Stale editors fail safely.

Migration 20261101143722_add_recipe_library applied to LifeOS. 173 local scenarios passed and real two-identity transactional recipe integration passed, with fixture rollback confirmed. Security Advisor adds no new findings. Computer Use stopped because it could not verify the browser URL; visual browser/mobile acceptance was not completed. Sharing between accounts, pantry matching and weekly planning remain separate features.

## Home space layout and naming (2026-11-01)

Implemented the approved public-facing Home & Family structure: Home, Kitchen, Shopping and Household Management. Dedicated warm dark tokens cover the home shell, recipe library and all home workflow dialogs. Removed duplicate context tabs only for home; swipe navigation follows the new primary sections and treats project/routine/maintenance routes as management. Existing paths and data remain compatible.

Home prioritizes real saved recipes and meal filters, then shopping and due work. Shopping has its own live list and quick input; general tasks exclude legacy shopping/routine/maintenance records surfaced in their dedicated views. Recipe details expand progressively; deep links from Home open a specific recipe or preselect a meal. All home dialogs use Radix with mobile bottom panels. Task edits preserve existing metadata. No backend migration or account-sharing implementation is part of this change.

Validation: 173 existing scenarios passed, production/PWA build passed, and focused lint passed. Chrome headless preview did not produce an image in this environment, so visual/device acceptance remains outstanding. Pantry/audits, meal planning and selective household sharing remain planned.

## Recipe editing and home light/navigation corrections

Separated edit/save button identities and prevented the edit click default action so switching modes cannot accidentally submit a newly reused button. Added a successful same-ID edit regression. Shared home theme tokens now cover warm light and dark content, portalled dialogs, global header and mobile dock. Mobile header hides secondary actions in a disclosure menu and uses a compact 52px row.

## Inventory and audit workflow

Added inventoryItems (Dexie v10), portable JSON backup, versioned cloud sync and per-item history carried atomically with stock. Count/purchase/correction modes distinguish replacement from additive stock; unknown is never zero. Multi-row preview supports structured entry, free text, Excel paste with reordered headers and combined quantities, plus lazy XLSX/CSV/TSV import. Full-location audits require explicit review of omitted rows. Stale source records abort the whole local batch. Separate expiry/place batches do not merge. Shopping additions are explicit.

Applied 20261101181201_add_inventory_audits to LifeOS; the real two-identity transactional integration passed and fixture rollback was confirmed. Security Advisor added no findings. 194 local cases passed before final UI packaging. Optional inventory capability prevents older cloud deployments from blocking existing spaces.

In response to UI feedback, adopted pinned Ant Design components with a light/dark provider, reduced the bulk entry to primary columns plus expandable details, and support direct multiline Excel paste into grid cells. Header/section spacing and full-image recipe cards were adjusted; native drop-downs in the new inventory workflow were replaced. Visual device acceptance is still required.

Final validation: 195 deterministic cases passed, actual XLSX ZIP/XML decoding passed with Arabic text and numeric quantities, TypeScript and focused lint passed after Ant Design installation. Final production/PWA build is recorded with this commit. Real Supabase inventory checks and rollback confirmed. Browser/mobile visual acceptance remains unverified; source changes address the supplied screenshots.

Mobile form follow-up: prevented flex compression of the inventory controls/fields, removed operation choices from new-item entry, and grouped nonessential fields behind optional details. New-item basics are name, quantity/unit and place. Unsaved close/delete now opens a separate, centered Ant Design confirmation rather than changing an easy-to-miss footer. Empty bulk forms close immediately; populated forms retain data when continuing. The underlying Radix form disables its focus trap while the confirmation is active.


## Home compact workflow pass — 2026-11-01
- Removed decorative Home welcome banner and repeated header slogan; reduced section title/panel sizing while keeping mobile touch targets.
- Inventory now offers compact list (default) and card views with the same filters/actions.
- XLSX, CSV, TSV, pasted cells and free text now populate the editable grid before preview/save. Imported rows append to existing rows, enforce the combined 500-row limit, and offer immediate undo (cleared after grid edits).
- No database/schema changes. Weekly meal/task planner remains outstanding: one Sunday–Saturday week, mobile day agenda and desktop seven-day view. Existing-item reviewed stocktake remains outstanding.
- Validation: 195 existing deterministic scenarios passed; TypeScript passed. Browser/mobile visual acceptance has not been performed for this pass.


## Inventory table workflow — 2026-11-01
- Added Ant Design inventory table with shared search/filter results, pagination, and explicit quantity editing. Desktop defaults to table; mobile defaults to list, with all three views selectable.
- Quantity editing captures the original row at edit start and uses existing audited/CAS-protected repository writes; errors retain input. Success describes local saving, not cloud confirmation.
- Inline structured add supports name, unknown quantity, unit and place, retaining unit/place for subsequent entries. Submission locks prevent duplicate rapid saves.
- Existing details dialog now occupies a side panel on desktop and full viewport on phones, retaining focus/discard handling.
- No schema changes. Weekly planner and reviewed-existing-item stocktake are still outstanding. Visual browser acceptance remains outstanding.
