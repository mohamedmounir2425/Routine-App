-- Work Batch 2: Multi-Select & External Assignees + Participant Avatars RPC
--
-- LOCAL MIGRATION FILE ONLY — DO NOT apply automatically.
-- Run in Supabase SQL Editor after:
--   1) 20261229010000_work_clickup_favorites_and_project_archive.sql
--   2) 20261229020000_work_folders_space_settings_and_sharing_rls.sql
--   3) 20261229030000_work_checklists_and_task_attachments.sql
--   4) 20261229040000_work_sharing_rls_composite_indexes.sql
--   5) 20261230010000_work_share_grants_write_rls.sql
--   6) 20261230020000_work_shared_tables_write_grants.sql

-- ============================================================================
-- 1. ADD assignees JSONB ARRAY ON public.life_tasks
--    Stores registered collaborators + external name-only people:
--      [{ "id": "...", "name": "...", "avatarUrl"?: "...", "isExternal"?: true }]
--    Existing assigned_user_id stays populated with the first registered user
--    for backward compatibility with RLS policies, filters, and older clients.
-- ============================================================================
alter table public.life_tasks
  add column if not exists assignees jsonb not null default '[]'::jsonb;

-- ============================================================================
-- 2. SAFE PARTICIPANT PROFILES + AVATARS (only connected share_grants users)
--    Returns avatar_url from auth.users metadata when available.
-- ============================================================================
create or replace function public.get_share_participant_avatars()
returns table (user_id uuid, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  with connected as (
    select sg.invited_by_user_id as uid
      from public.share_grants sg
     where sg.shared_with_user_id = (select auth.uid())
       and sg.status in ('pending', 'accepted')
    union
    select sg.shared_with_user_id as uid
      from public.share_grants sg
     where sg.invited_by_user_id = (select auth.uid())
       and sg.shared_with_user_id is not null
       and sg.status in ('pending', 'accepted')
  )
  select p.id as user_id,
         coalesce(nullif(btrim(p.user_name), ''), 'عضو مشارك') as display_name,
         coalesce(
           nullif(btrim(u.raw_user_meta_data->>'avatar_url'), ''),
           nullif(btrim(u.raw_user_meta_data->>'picture'), '')
         ) as avatar_url
    from public.profiles p
    join connected c on c.uid = p.id
    left join auth.users u on u.id = p.id;
$$;

revoke all on function public.get_share_participant_avatars() from public, anon;
grant execute on function public.get_share_participant_avatars() to authenticated;

notify pgrst, 'reload schema';
