-- Work Whole-Space & Selective Dependency Sharing RLS
--
-- Adds:
--   1) share_grants.include_children (boolean default true)
--      Controls whether a Space/Folder/List share includes nested children
--      or cross-list task dependencies (depends_on_task_ids).
--   2) share_grants.target_title (optional display snapshot for pending invites)
--   3) Whole Work Space sharing via user_space_id = 'work'
--      (share_grants_privacy_guard remains intact — health/worship/finance/today blocked!)
--   4) Read-only dependency task access when sharing a List with include_children = true
--   5) Entity-aware has_work_share_access(..., p_entity) with 5-arg backward-compat wrapper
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

-- ============================================================================
-- 1. EXTEND public.share_grants
-- ============================================================================
alter table public.share_grants
  add column if not exists include_children boolean not null default true,
  add column if not exists target_title text check (target_title is null or length(target_title) <= 200);

-- Ensure active whole-workspace shares stay unique per owner/recipient
create unique index if not exists share_grants_work_space_user_active_uk
  on public.share_grants (invited_by_user_id, user_space_id, shared_with_user_id)
  where user_space_id = 'work' and shared_with_user_id is not null and status in ('pending', 'accepted');

create unique index if not exists share_grants_work_space_email_active_uk
  on public.share_grants (invited_by_user_id, user_space_id, lower(invited_email))
  where user_space_id = 'work' and invited_email is not null and status in ('pending', 'accepted');

-- ============================================================================
-- 2. PREVENT RECIPIENTS FROM TAMPERING WITH include_children OR target_title
-- ============================================================================
create or replace function lifeos_internal.guard_share_grant_recipient_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is not null
     and uid = old.shared_with_user_id
     and uid <> old.user_id
     and uid <> old.invited_by_user_id then
    if new.id is distinct from old.id
       or new.user_id is distinct from old.user_id
       or new.invited_by_user_id is distinct from old.invited_by_user_id
       or new.shared_with_user_id is distinct from old.shared_with_user_id
       or new.invited_email is distinct from old.invited_email
       or new.invited_at is distinct from old.invited_at
       or new.revoked_at is distinct from old.revoked_at
       or new.partner_display_name is distinct from old.partner_display_name
       or new.user_space_id is distinct from old.user_space_id
       or new.task_id is distinct from old.task_id
       or new.project_id is distinct from old.project_id
       or new.goal_plan_id is distinct from old.goal_plan_id
       or new.workstream_id is distinct from old.workstream_id
       or new.folder_id is distinct from old.folder_id
       or new.section_scope is distinct from old.section_scope
       or new.permission is distinct from old.permission
       or new.include_children is distinct from old.include_children
       or new.target_title is distinct from old.target_title then
      raise exception 'Recipients can only accept or decline share invitations'
        using errcode = '42501';
    end if;

    if old.status = 'revoked' then
      raise exception 'Revoked share invitations cannot be modified by recipients'
        using errcode = '42501';
    end if;

    if new.status not in ('accepted', 'declined') then
      raise exception 'Recipients can only set status to accepted or declined'
        using errcode = '42501';
    end if;

    if new.status = 'accepted' and old.status <> 'pending' then
      raise exception 'Only pending share invitations can be accepted'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists lifeos_guard_share_grant_recipient_update on public.share_grants;
create trigger lifeos_guard_share_grant_recipient_update
  before update on public.share_grants
  for each row
  execute function lifeos_internal.guard_share_grant_recipient_update();

-- ============================================================================
-- 3. READ-ONLY ACCESS TO CROSS-LIST TASK DEPENDENCIES (depends_on_task_ids)
--    Grants SELECT only when a shared List (with include_children = true)
--    contains a task that depends on p_task_id inside the same owner's work space.
-- ============================================================================
create or replace function lifeos_internal.has_work_task_dependency_view_access(
  p_owner_id uuid,
  p_task_id text
) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.share_grants sg
    join public.life_tasks lt
      on lt.user_id = p_owner_id
     and lt.space_id = 'work'
     and lt.project_id = sg.project_id
     and lt.depends_on_task_ids is not null
     and p_task_id = any(lt.depends_on_task_ids)
    where sg.invited_by_user_id = p_owner_id
      and sg.shared_with_user_id = (select auth.uid())
      and sg.user_space_id is null
      and sg.project_id is not null
      and sg.include_children = true
      and sg.status = 'accepted'
  );
$$;

revoke all on function lifeos_internal.has_work_task_dependency_view_access(uuid, text) from public;
grant execute on function lifeos_internal.has_work_task_dependency_view_access(uuid, text) to authenticated;

-- ============================================================================
-- 4. ENTITY-AWARE has_work_share_access (6-arg) + 5-arg BACKWARD COMPAT WRAPPER
-- ============================================================================
create or replace function lifeos_internal.has_work_share_access(
  p_owner_id uuid,
  p_workstream_id text,
  p_folder_id text,
  p_project_id text,
  p_required_permission text default 'view',
  p_entity text default 'any'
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
      and sg.goal_plan_id is null
      and sg.status = 'accepted'
      and (p_required_permission = 'view' or sg.permission = 'edit')
      and (sg.user_space_id is null or sg.user_space_id = 'work')
      and (
        -- Branch 1: Whole Work Space (all Spaces, Folders, Lists & Tasks)
        sg.user_space_id = 'work'

        -- Branch 2: Space (workstream) share
        or (
          sg.user_space_id is null
          and sg.workstream_id is not null
          and (
            (
              p_entity in ('any', 'workstream')
              and p_workstream_id is not null
              and p_workstream_id = sg.workstream_id
            )
            or (
              p_entity in ('any', 'folder')
              and sg.include_children = true
              and (
                (p_workstream_id is not null and p_workstream_id = sg.workstream_id)
                or (
                  p_folder_id is not null
                  and exists (
                    select 1
                    from public.work_folders wf
                    where wf.id = p_folder_id
                      and wf.user_id = p_owner_id
                      and wf.workstream_id = sg.workstream_id
                  )
                )
              )
            )
            or (
              p_entity in ('any', 'project')
              and (
                (
                  sg.include_children = true
                  and (
                    (p_workstream_id is not null and p_workstream_id = sg.workstream_id)
                    or (
                      p_folder_id is not null
                      and exists (
                        select 1
                        from public.work_folders wf
                        where wf.id = p_folder_id
                          and wf.user_id = p_owner_id
                          and wf.workstream_id = sg.workstream_id
                      )
                    )
                    or (
                      p_project_id is not null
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
                  )
                )
                or (
                  sg.include_children = false
                  and p_folder_id is null
                  and (
                    (p_workstream_id is not null and p_workstream_id = sg.workstream_id)
                    or (
                      p_project_id is not null
                      and exists (
                        select 1
                        from public.projects pr
                        where pr.id = p_project_id
                          and pr.user_id = p_owner_id
                          and pr.space_id = 'work'
                          and pr.workstream_id = sg.workstream_id
                          and pr.folder_id is null
                      )
                    )
                  )
                )
              )
            )
            or (
              p_entity in ('any', 'task')
              and (
                (
                  sg.include_children = true
                  and (
                    (p_workstream_id is not null and p_workstream_id = sg.workstream_id)
                    or (
                      p_project_id is not null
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
                  )
                )
                or (
                  sg.include_children = false
                  and (
                    (p_project_id is null and p_workstream_id is not null and p_workstream_id = sg.workstream_id)
                    or (
                      p_project_id is not null
                      and exists (
                        select 1
                        from public.projects pr
                        where pr.id = p_project_id
                          and pr.user_id = p_owner_id
                          and pr.space_id = 'work'
                          and pr.workstream_id = sg.workstream_id
                          and pr.folder_id is null
                      )
                    )
                  )
                )
              )
            )
          )
        )

        -- Branch 3: Folder share
        or (
          sg.user_space_id is null
          and sg.folder_id is not null
          and (
            (
              p_entity in ('any', 'folder')
              and p_folder_id is not null
              and p_folder_id = sg.folder_id
            )
            or (
              p_entity in ('any', 'project')
              and (
                (p_folder_id is not null and p_folder_id = sg.folder_id)
                or (
                  p_project_id is not null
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
            )
            or (
              p_entity in ('any', 'task')
              and sg.include_children = true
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
        )

        -- Branch 4: List/Project share
        or (
          sg.user_space_id is null
          and sg.project_id is not null
          and p_entity in ('any', 'project', 'task')
          and p_project_id is not null
          and p_project_id = sg.project_id
        )
      )
  );
$$;

revoke all on function lifeos_internal.has_work_share_access(uuid, text, text, text, text, text) from public;
grant execute on function lifeos_internal.has_work_share_access(uuid, text, text, text, text, text) to authenticated;

-- 5-arg backward-compatibility wrapper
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
  select lifeos_internal.has_work_share_access(
    p_owner_id, p_workstream_id, p_folder_id, p_project_id, p_required_permission, 'any'
  );
$$;

revoke all on function lifeos_internal.has_work_share_access(uuid, text, text, text, text) from public;
grant execute on function lifeos_internal.has_work_share_access(uuid, text, text, text, text) to authenticated;

-- ============================================================================
-- 5. UPDATE GRANULAR RLS POLICIES WITH EXPLICIT p_entity
-- ============================================================================
-- workstreams
drop policy if exists shared_work_workstreams_select on public.workstreams;
create policy shared_work_workstreams_select
  on public.workstreams
  for select to authenticated
  using (lifeos_internal.has_work_share_access(user_id, id, null, null, 'view', 'workstream'));

drop policy if exists shared_work_workstreams_update on public.workstreams;
create policy shared_work_workstreams_update
  on public.workstreams
  for update to authenticated
  using (lifeos_internal.has_work_share_access(user_id, id, null, null, 'edit', 'workstream'))
  with check (lifeos_internal.has_work_share_access(user_id, id, null, null, 'edit', 'workstream'));

-- work_folders
drop policy if exists shared_work_folders_select on public.work_folders;
create policy shared_work_folders_select
  on public.work_folders
  for select to authenticated
  using (lifeos_internal.has_work_share_access(user_id, workstream_id, id, null, 'view', 'folder'));

drop policy if exists shared_work_folders_insert on public.work_folders;
create policy shared_work_folders_insert
  on public.work_folders
  for insert to authenticated
  with check (lifeos_internal.has_work_share_access(user_id, workstream_id, null, null, 'edit', 'folder'));

drop policy if exists shared_work_folders_update on public.work_folders;
create policy shared_work_folders_update
  on public.work_folders
  for update to authenticated
  using (lifeos_internal.has_work_share_access(user_id, workstream_id, id, null, 'edit', 'folder'))
  with check (lifeos_internal.has_work_share_access(user_id, workstream_id, id, null, 'edit', 'folder'));

drop policy if exists shared_work_folders_delete on public.work_folders;
create policy shared_work_folders_delete
  on public.work_folders
  for delete to authenticated
  using (lifeos_internal.has_work_share_access(user_id, workstream_id, id, null, 'edit', 'folder'));

-- projects (strictly space_id = 'work')
drop policy if exists shared_work_projects_select on public.projects;
create policy shared_work_projects_select
  on public.projects
  for select to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, id, 'view', 'project')
  );

drop policy if exists shared_work_projects_insert on public.projects;
create policy shared_work_projects_insert
  on public.projects
  for insert to authenticated
  with check (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, null, 'edit', 'project')
  );

drop policy if exists shared_work_projects_update on public.projects;
create policy shared_work_projects_update
  on public.projects
  for update to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, id, 'edit', 'project')
  )
  with check (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, id, 'edit', 'project')
  );

drop policy if exists shared_work_projects_delete on public.projects;
create policy shared_work_projects_delete
  on public.projects
  for delete to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, id, 'edit', 'project')
  );

-- life_tasks (strictly space_id = 'work')
drop policy if exists shared_work_life_tasks_select on public.life_tasks;
create policy shared_work_life_tasks_select
  on public.life_tasks
  for select to authenticated
  using (
    space_id = 'work'
    and (
      lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'view', 'task')
      or lifeos_internal.has_work_task_dependency_view_access(user_id, id)
    )
  );

drop policy if exists shared_work_life_tasks_insert on public.life_tasks;
create policy shared_work_life_tasks_insert
  on public.life_tasks
  for insert to authenticated
  with check (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'edit', 'task')
  );

drop policy if exists shared_work_life_tasks_update on public.life_tasks;
create policy shared_work_life_tasks_update
  on public.life_tasks
  for update to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'edit', 'task')
  )
  with check (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'edit', 'task')
  );

drop policy if exists shared_work_life_tasks_delete on public.life_tasks;
create policy shared_work_life_tasks_delete
  on public.life_tasks
  for delete to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'edit', 'task')
  );

notify pgrst, 'reload schema';
