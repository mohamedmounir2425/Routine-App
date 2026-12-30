-- Work Custom Fields (Lightweight JSONB on projects & life_tasks — zero extra tables)
--
-- LOCAL MIGRATION FILE ONLY — DO NOT apply automatically.
-- Run in Supabase SQL Editor after:
--   1) 20261229010000_work_clickup_favorites_and_project_archive.sql
--   2) 20261229020000_work_folders_space_settings_and_sharing_rls.sql
--   3) 20261229030000_work_checklists_and_task_attachments.sql
--   4) 20261229040000_work_sharing_rls_composite_indexes.sql
--   5) 20261230010000_work_share_grants_write_rls.sql
--   6) 20261230020000_work_shared_tables_write_grants.sql
--   7) 20261230030000_work_task_assignees.sql
--   8) 20261230040000_work_full_space_and_selective_sharing_rls.sql

-- ============================================================================
-- 1. List-level custom field definitions (capped in UI at 8 per List)
--    Shape: [{ "id": "cf_...", "name": "السعر", "type": "money", "currency": "ج.م", "options"?: [...] }]
-- ============================================================================
alter table public.projects
  add column if not exists custom_fields jsonb not null default '[]'::jsonb;

-- ============================================================================
-- 2. Task-level custom field values keyed by custom field id
--    Shape: { "cf_...": 2500 }
-- ============================================================================
alter table public.life_tasks
  add column if not exists custom_field_values jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
