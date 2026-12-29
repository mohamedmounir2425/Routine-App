-- Work Sharing RLS Composite Indexes (Supabase Free Tier Query Performance)
-- LOCAL MIGRATION FILE ONLY — apply via Supabase SQL Editor AFTER:
--   1) 20261229010000_work_clickup_favorites_and_project_archive.sql
--   2) 20261229020000_work_folders_space_settings_and_sharing_rls.sql
--   3) 20261229030000_work_checklists_and_task_attachments.sql
--
-- Accelerates lifeos_internal.has_work_share_access(...) EXISTS subqueries
-- and active work share lookups for 8-10 member teams.

create index if not exists projects_owner_space_workstream_idx
  on public.projects (user_id, space_id, workstream_id)
  where space_id = 'work' and workstream_id is not null;

create index if not exists life_tasks_owner_space_project_idx
  on public.life_tasks (user_id, space_id, project_id)
  where space_id = 'work' and project_id is not null;

create index if not exists life_tasks_owner_space_workstream_idx
  on public.life_tasks (user_id, space_id, workstream_id)
  where space_id = 'work' and workstream_id is not null;

create index if not exists share_grants_owner_active_work_idx
  on public.share_grants (invited_by_user_id, status)
  where user_space_id is null
    and goal_plan_id is null
    and status in ('pending', 'accepted');

notify pgrst, 'reload schema';
