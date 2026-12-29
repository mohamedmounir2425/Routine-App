-- Fix: permission denied for table life_tasks / projects / workstreams / work_folders (42501)
-- Migration 20261101140907 revoked INSERT, UPDATE, DELETE on public.life_tasks and public.projects
-- from authenticated (because owner sync uses SECURITY DEFINER sync_apply_mutation).
-- Migration 20261229020000 added RLS policies for shared Work collaboration, but did not restore
-- table-level write privileges for authenticated — blocking teammates from adding/editing tasks.
-- RLS policies strictly remain the gatekeeper (owner or accepted 'edit' share_grant inside space_id = 'work').
--
-- LOCAL MIGRATION FILE ONLY — apply via Supabase SQL Editor after reviewing.

grant select, insert, update, delete on public.life_tasks to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.workstreams to authenticated;
grant select, insert, update, delete on public.work_folders to authenticated;

-- Also ensure Space-level shares (sg.workstream_id) cover projects inside folders of that Space
-- even if projects.workstream_id is null.
create or replace function lifeos_internal.has_work_share_access(
  p_owner_id uuid,
  p_workstream_id text,
  p_folder_id text,
  p_project_id text,
  p_required_permission text default 'view'
) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.share_grants sg
    where sg.invited_by_user_id = p_owner_id
      and sg.shared_with_user_id = (select auth.uid())
      and sg.user_space_id is null
      and sg.status = 'accepted'
      and (p_required_permission = 'view' or sg.permission = 'edit')
      and (
        (sg.workstream_id is not null and p_workstream_id is not null and sg.workstream_id = p_workstream_id)
        or (sg.folder_id is not null and p_folder_id is not null and sg.folder_id = p_folder_id)
        or (sg.project_id is not null and p_project_id is not null and sg.project_id = p_project_id)
        or (
          sg.workstream_id is not null
          and p_folder_id is not null
          and exists (
            select 1
            from public.work_folders wf
            where wf.id = p_folder_id
              and wf.user_id = p_owner_id
              and wf.workstream_id = sg.workstream_id
          )
        )
        or (
          sg.workstream_id is not null
          and p_project_id is not null
          and exists (
            select 1
            from public.projects pr
            left join public.work_folders wf
              on wf.id = pr.folder_id
             and wf.user_id = p_owner_id
            where pr.id = p_project_id
              and pr.user_id = p_owner_id
              and pr.space_id = 'work'
              and (pr.workstream_id = sg.workstream_id or wf.workstream_id = sg.workstream_id)
          )
        )
        or (
          sg.folder_id is not null
          and p_project_id is not null
          and exists (
            select 1
            from public.projects pr
            where pr.id = p_project_id
              and pr.user_id = p_owner_id
              and pr.space_id = 'work'
              and pr.folder_id = sg.folder_id
          )
        )
      )
  );
$$;

revoke all on function lifeos_internal.has_work_share_access(uuid, text, text, text, text) from public;
grant execute on function lifeos_internal.has_work_share_access(uuid, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
