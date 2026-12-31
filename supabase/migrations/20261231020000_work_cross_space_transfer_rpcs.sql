-- Phase 2: Safe Cross-Owner / Cross-Space Move & Copy RPCs for Work Lists (projects) and Folders (work_folders)
--
-- Implements a safe 3-step transfer architecture so Storage attachments (<owner_id>/<task_id>/...)
-- are NEVER orphaned or blocked by RLS (403):
--   1. public.work_copy_container_across_owners(...) copies Folder / Project(s) / LifeTasks into target owner
--      while leaving source 100% intact, returning oldTaskId -> newTaskId and attachmentsToCopy.
--   2. Client downloads & uploads Storage attachment files into <targetOwnerId>/<newTaskId>/... and updates
--      destination tasks' `attachments` metadata.
--   3. Only after Step 2 succeeds (for Move mode), client calls public.work_delete_transferred_source(...)
--      which deletes source rows inside a transaction (lifeos_track_version triggers automatically write
--      sync_entity_versions tombstones for the source owner).
--
-- LOCAL MIGRATION FILE ONLY — DO NOT execute automatically.
-- Apply in Supabase SQL Editor after:
--   20261230060000_fix_shared_work_attachments_and_dependency_rls.sql

-- ============================================================================
-- 1. STEP 1 RPC: COPY CONTAINER (PROJECT OR FOLDER) INTO TARGET OWNER SPACE
-- ============================================================================
create or replace function public.work_copy_container_across_owners(
  p_entity_kind text,
  p_source_owner_id uuid,
  p_source_id text,
  p_target_owner_id uuid,
  p_target_workstream_id text default null,
  p_target_folder_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_src_folder public.work_folders%rowtype;
  v_src_proj public.projects%rowtype;
  v_target_folder public.work_folders%rowtype;
  v_target_ws_id text := p_target_workstream_id;
  v_dest_folder_id text := p_target_folder_id;
  v_new_folder_id text := null;
  v_source_project_ids text[] := array[]::text[];
  v_new_project_ids text[] := array[]::text[];
  v_project_map jsonb := '{}'::jsonb;
  v_task_map jsonb := '{}'::jsonb;
  v_attachments_to_copy jsonb := '[]'::jsonb;
  v_proj_row public.projects%rowtype;
  v_new_proj_id text;
  v_task_row public.life_tasks%rowtype;
  v_new_task_id text;
  v_remapped_deps text[];
  v_dep_id text;
  v_mapped_dep text;
  v_copied_task_count integer := 0;
  v_now timestamptz := clock_timestamp();
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_entity_kind is null or p_entity_kind not in ('project', 'folder') then
    raise exception 'Invalid entity kind: must be project or folder' using errcode = '22023';
  end if;

  if p_source_owner_id is null or p_target_owner_id is null or p_source_id is null or length(btrim(p_source_id)) = 0 then
    raise exception 'Source owner, source id, and target owner are required' using errcode = '22023';
  end if;

  -- 1A. Load & authorize source (requires owner OR accepted 'view' share grant)
  if p_entity_kind = 'folder' then
    select * into v_src_folder
    from public.work_folders
    where id = p_source_id and user_id = p_source_owner_id;

    if not found then
      raise exception 'Source folder not found' using errcode = 'P0002';
    end if;

    if p_source_owner_id <> v_uid and not lifeos_internal.has_work_share_access(
      p_source_owner_id,
      v_src_folder.workstream_id,
      v_src_folder.id,
      null,
      'view',
      'folder'
    ) then
      raise exception 'Not authorized to read source folder' using errcode = '42501';
    end if;

    if p_target_folder_id is not null then
      raise exception 'Folders cannot be nested inside another folder' using errcode = '22023';
    end if;

    if v_target_ws_id is null or length(btrim(v_target_ws_id)) = 0 then
      raise exception 'Target Space is required when copying or moving a folder' using errcode = '22023';
    end if;
  else
    select * into v_src_proj
    from public.projects
    where id = p_source_id and user_id = p_source_owner_id and space_id = 'work';

    if not found then
      raise exception 'Source list not found' using errcode = 'P0002';
    end if;

    if p_source_owner_id <> v_uid and not lifeos_internal.has_work_share_access(
      p_source_owner_id,
      v_src_proj.workstream_id,
      v_src_proj.folder_id,
      v_src_proj.id,
      'view',
      'project'
    ) then
      raise exception 'Not authorized to read source list' using errcode = '42501';
    end if;
  end if;

  -- 1B. Validate target folder / space existence & authorize write (owner OR accepted 'edit' share grant)
  if p_target_folder_id is not null then
    select * into v_target_folder
    from public.work_folders
    where id = p_target_folder_id and user_id = p_target_owner_id;

    if not found then
      raise exception 'Target folder not found' using errcode = 'P0002';
    end if;

    if v_target_ws_id is null then
      v_target_ws_id := v_target_folder.workstream_id;
    elsif v_target_ws_id <> v_target_folder.workstream_id then
      raise exception 'Target folder does not belong to target Space' using errcode = '22023';
    end if;
  end if;

  if v_target_ws_id is not null then
    if not exists (
      select 1 from public.workstreams
      where id = v_target_ws_id and user_id = p_target_owner_id
    ) then
      raise exception 'Target Space not found' using errcode = 'P0002';
    end if;
  end if;

  if p_target_owner_id <> v_uid and not lifeos_internal.has_work_share_access(
    p_target_owner_id,
    v_target_ws_id,
    p_target_folder_id,
    null,
    'edit',
    case when p_entity_kind = 'folder' then 'folder' else 'project' end
  ) then
    raise exception 'Not authorized to write to destination Space' using errcode = '42501';
  end if;

  -- Serialize writes for target owner (consistent with apply_sync_mutation)
  perform pg_advisory_xact_lock(hashtextextended(p_target_owner_id::text, 0));

  -- 1C. Copy folder (if folder transfer)
  if p_entity_kind = 'folder' then
    v_new_folder_id := 'fld_' || replace(gen_random_uuid()::text, '-', '');
    insert into public.work_folders (
      id, user_id, workstream_id, name, description, color, icon,
      is_favorite, is_private, is_archived, sort_order, created_at, updated_at
    ) values (
      v_new_folder_id,
      p_target_owner_id,
      v_target_ws_id,
      v_src_folder.name,
      v_src_folder.description,
      v_src_folder.color,
      v_src_folder.icon,
      false,
      v_src_folder.is_private,
      v_src_folder.is_archived,
      v_src_folder.sort_order,
      v_now,
      v_now
    );
    v_dest_folder_id := v_new_folder_id;

    select coalesce(array_agg(id order by created_at asc), array[]::text[])
    into v_source_project_ids
    from public.projects
    where user_id = p_source_owner_id
      and space_id = 'work'
      and folder_id = p_source_id;
  else
    v_source_project_ids := array[p_source_id];
  end if;

  -- 1D. Copy project(s)
  for v_proj_row in
    select *
    from public.projects
    where user_id = p_source_owner_id
      and space_id = 'work'
      and id = any(v_source_project_ids)
    order by created_at asc
  loop
    v_new_proj_id := 'proj_' || replace(gen_random_uuid()::text, '-', '');
    insert into public.projects (
      id, user_id, space_id, title, description, status, steps,
      next_action_id, next_action_title, target_date, review_date,
      household_id, visibility, created_at, completed_at,
      repository_url, dev_url, api_url, branch, run_command,
      requires_vpn, setup_notes, workstream_id, folder_id,
      start_date, color, icon, hourly_rate, is_favorite, is_archived, custom_fields
    ) values (
      v_new_proj_id,
      p_target_owner_id,
      'work',
      v_proj_row.title,
      v_proj_row.description,
      v_proj_row.status,
      v_proj_row.steps,
      v_proj_row.next_action_id,
      v_proj_row.next_action_title,
      v_proj_row.target_date,
      v_proj_row.review_date,
      null,
      'private',
      v_now,
      v_proj_row.completed_at,
      v_proj_row.repository_url,
      v_proj_row.dev_url,
      v_proj_row.api_url,
      v_proj_row.branch,
      v_proj_row.run_command,
      v_proj_row.requires_vpn,
      v_proj_row.setup_notes,
      v_target_ws_id,
      v_dest_folder_id,
      v_proj_row.start_date,
      v_proj_row.color,
      v_proj_row.icon,
      v_proj_row.hourly_rate,
      false,
      v_proj_row.is_archived,
      coalesce(v_proj_row.custom_fields, '[]'::jsonb)
    );
    v_project_map := jsonb_set(v_project_map, array[v_proj_row.id], to_jsonb(v_new_proj_id));
    v_new_project_ids := array_append(v_new_project_ids, v_new_proj_id);
  end loop;

  -- 1E. Pass 1: allocate new task IDs so internal depends_on_task_ids remap cleanly
  for v_task_row in
    select id
    from public.life_tasks
    where user_id = p_source_owner_id
      and space_id = 'work'
      and project_id = any(v_source_project_ids)
    order by created_at asc
  loop
    v_new_task_id := 'task_' || replace(gen_random_uuid()::text, '-', '');
    v_task_map := jsonb_set(v_task_map, array[v_task_row.id], to_jsonb(v_new_task_id));
  end loop;

  -- 1F. Pass 2: insert tasks under destination owner (attachments empty until Step 2 client Storage copy)
  for v_task_row in
    select *
    from public.life_tasks
    where user_id = p_source_owner_id
      and space_id = 'work'
      and project_id = any(v_source_project_ids)
    order by created_at asc
  loop
    v_new_task_id := v_task_map ->> v_task_row.id;

    v_remapped_deps := array[]::text[];
    if v_task_row.depends_on_task_ids is not null then
      foreach v_dep_id in array v_task_row.depends_on_task_ids loop
        v_mapped_dep := v_task_map ->> v_dep_id;
        if v_mapped_dep is not null then
          v_remapped_deps := array_append(v_remapped_deps, v_mapped_dep);
        end if;
      end loop;
    end if;

    insert into public.life_tasks (
      id, user_id, space_id, title, description, due_date, scheduled_time,
      estimated_minutes, priority, status, is_completed, completed_at,
      is_recurring, recurrence_rule, recurring_completion_dates,
      source_type, source_id, project_id, plan_id, milestone_id,
      focus_sessions, actual_minutes, waiting_context, interruption_context,
      deadline_at, commitment, goal_impact, depends_on_task_ids,
      available_from, is_someday, review_date, task_category,
      household_id, visibility, assigned_user_id, completed_by_user_id,
      workstream_id, start_date, board_order, subtasks,
      is_all_day, start_at, end_at, calendar_item_type,
      tags, is_favorite, is_archived, checklists, attachments,
      assignees, custom_field_values, created_at, updated_at, client_data_version
    ) values (
      v_new_task_id,
      p_target_owner_id,
      'work',
      v_task_row.title,
      v_task_row.description,
      v_task_row.due_date,
      v_task_row.scheduled_time,
      v_task_row.estimated_minutes,
      v_task_row.priority,
      v_task_row.status,
      v_task_row.is_completed,
      v_task_row.completed_at,
      v_task_row.is_recurring,
      v_task_row.recurrence_rule,
      coalesce(v_task_row.recurring_completion_dates, array[]::text[]),
      'project',
      v_task_row.source_id,
      v_project_map ->> v_task_row.project_id,
      null,
      null,
      coalesce(v_task_row.focus_sessions, '[]'::jsonb),
      coalesce(v_task_row.actual_minutes, 0),
      v_task_row.waiting_context,
      v_task_row.interruption_context,
      v_task_row.deadline_at,
      v_task_row.commitment,
      v_task_row.goal_impact,
      v_remapped_deps,
      v_task_row.available_from,
      coalesce(v_task_row.is_someday, false),
      v_task_row.review_date,
      v_task_row.task_category,
      null,
      'private',
      v_task_row.assigned_user_id,
      v_task_row.completed_by_user_id,
      v_target_ws_id,
      v_task_row.start_date,
      v_task_row.board_order,
      coalesce(v_task_row.subtasks, '[]'::jsonb),
      v_task_row.is_all_day,
      v_task_row.start_at,
      v_task_row.end_at,
      v_task_row.calendar_item_type,
      coalesce(v_task_row.tags, array[]::text[]),
      false,
      coalesce(v_task_row.is_archived, false),
      coalesce(v_task_row.checklists, '[]'::jsonb),
      '[]'::jsonb,
      coalesce(v_task_row.assignees, '[]'::jsonb),
      coalesce(v_task_row.custom_field_values, '{}'::jsonb),
      v_now,
      v_now,
      greatest(coalesce(v_task_row.client_data_version, 7), 7)
    );

    v_copied_task_count := v_copied_task_count + 1;

    if v_task_row.attachments is not null
       and jsonb_typeof(v_task_row.attachments) = 'array'
       and jsonb_array_length(v_task_row.attachments) > 0 then
      v_attachments_to_copy := v_attachments_to_copy || jsonb_build_array(
        jsonb_build_object(
          'oldTaskId', v_task_row.id,
          'newTaskId', v_new_task_id,
          'attachments', v_task_row.attachments
        )
      );
    end if;
  end loop;

  return jsonb_build_object(
    'newFolderId', v_new_folder_id,
    'newProjectIds', to_jsonb(v_new_project_ids),
    'projectIdMap', v_project_map,
    'taskIdMap', v_task_map,
    'attachmentsToCopy', v_attachments_to_copy,
    'copiedProjectCount', coalesce(array_length(v_new_project_ids, 1), 0),
    'copiedTaskCount', v_copied_task_count
  );
end;
$$;

revoke all on function public.work_copy_container_across_owners(text, uuid, text, uuid, text, text) from public, anon;
grant execute on function public.work_copy_container_across_owners(text, uuid, text, uuid, text, text) to authenticated;

-- ============================================================================
-- 2. STEP 3 RPC: DELETE SOURCE AFTER COPY & STORAGE ATTACHMENTS SUCCEED
-- ============================================================================
create or replace function public.work_delete_transferred_source(
  p_entity_kind text,
  p_source_owner_id uuid,
  p_source_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_src_folder public.work_folders%rowtype;
  v_src_proj public.projects%rowtype;
  v_deleted_folder_id text := null;
  v_deleted_project_ids text[] := array[]::text[];
  v_deleted_task_ids text[] := array[]::text[];
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_entity_kind is null or p_entity_kind not in ('project', 'folder') then
    raise exception 'Invalid entity kind: must be project or folder' using errcode = '22023';
  end if;

  if p_source_owner_id is null or p_source_id is null or length(btrim(p_source_id)) = 0 then
    raise exception 'Source owner and source id are required' using errcode = '22023';
  end if;

  if p_entity_kind = 'folder' then
    select * into v_src_folder
    from public.work_folders
    where id = p_source_id and user_id = p_source_owner_id;

    if not found then
      raise exception 'Source folder not found' using errcode = 'P0002';
    end if;

    if p_source_owner_id <> v_uid and not lifeos_internal.has_work_share_access(
      p_source_owner_id,
      v_src_folder.workstream_id,
      v_src_folder.id,
      null,
      'edit',
      'folder'
    ) then
      raise exception 'Not authorized to move/delete source folder' using errcode = '42501';
    end if;

    perform pg_advisory_xact_lock(hashtextextended(p_source_owner_id::text, 0));

    select coalesce(array_agg(id), array[]::text[])
    into v_deleted_project_ids
    from public.projects
    where user_id = p_source_owner_id
      and space_id = 'work'
      and folder_id = p_source_id;

    select coalesce(array_agg(id), array[]::text[])
    into v_deleted_task_ids
    from public.life_tasks
    where user_id = p_source_owner_id
      and space_id = 'work'
      and project_id = any(v_deleted_project_ids);

    delete from public.life_tasks
    where user_id = p_source_owner_id
      and space_id = 'work'
      and id = any(v_deleted_task_ids);

    delete from public.projects
    where user_id = p_source_owner_id
      and space_id = 'work'
      and id = any(v_deleted_project_ids);

    delete from public.work_folders
    where id = p_source_id and user_id = p_source_owner_id;

    v_deleted_folder_id := p_source_id;
  else
    select * into v_src_proj
    from public.projects
    where id = p_source_id and user_id = p_source_owner_id and space_id = 'work';

    if not found then
      raise exception 'Source list not found' using errcode = 'P0002';
    end if;

    if p_source_owner_id <> v_uid and not lifeos_internal.has_work_share_access(
      p_source_owner_id,
      v_src_proj.workstream_id,
      v_src_proj.folder_id,
      v_src_proj.id,
      'edit',
      'project'
    ) then
      raise exception 'Not authorized to move/delete source list' using errcode = '42501';
    end if;

    perform pg_advisory_xact_lock(hashtextextended(p_source_owner_id::text, 0));

    v_deleted_project_ids := array[p_source_id];

    select coalesce(array_agg(id), array[]::text[])
    into v_deleted_task_ids
    from public.life_tasks
    where user_id = p_source_owner_id
      and space_id = 'work'
      and project_id = p_source_id;

    delete from public.life_tasks
    where user_id = p_source_owner_id
      and space_id = 'work'
      and id = any(v_deleted_task_ids);

    delete from public.projects
    where id = p_source_id and user_id = p_source_owner_id and space_id = 'work';
  end if;

  return jsonb_build_object(
    'deletedFolderId', v_deleted_folder_id,
    'deletedProjectIds', to_jsonb(v_deleted_project_ids),
    'deletedTaskIds', to_jsonb(v_deleted_task_ids)
  );
end;
$$;

revoke all on function public.work_delete_transferred_source(text, uuid, text) from public, anon;
grant execute on function public.work_delete_transferred_source(text, uuid, text) to authenticated;

notify pgrst, 'reload schema';
