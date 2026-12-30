-- Fix: Shared Work attachment preview/download & dependency RLS ambiguity (PostgreSQL 42725)
--
-- Root cause:
--   Migration 20261230040000 created BOTH a 5-arg and a 6-arg (p_entity text default 'any')
--   overload of lifeos_internal.has_work_share_access.
--   When lifeos_internal.can_access_task_attachment calls has_work_share_access with 5 args,
--   PostgreSQL throws ERROR 42725 (function is not unique) for every non-owner collaborator,
--   blocking storage.objects SELECT/INSERT/UPDATE/DELETE on task-attachments.
--
-- Fix:
--   1) Drop the redundant 5-arg wrapper (the 6-arg function with p_entity DEFAULT 'any'
--      handles both 5-arg and 6-arg callers cleanly with zero ambiguity).
--   2) Re-declare can_access_task_attachment calling the 6-arg function explicitly with
--      p_entity = 'task', and also allow read-only ('view') access for cross-list
--      dependency tasks granted by has_work_task_dependency_view_access.
--
-- LOCAL MIGRATION FILE ONLY — apply via Supabase SQL Editor after reviewing.
-- Prerequisites:
--   20261229030000_work_checklists_and_task_attachments.sql
--   20261230040000_work_full_space_and_selective_sharing_rls.sql

drop function if exists lifeos_internal.has_work_share_access(uuid, text, text, text, text);

create or replace function lifeos_internal.can_access_task_attachment(
  p_object_name text,
  p_required_permission text default 'view'
) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_parts text[];
  v_owner_text text;
  v_owner_id uuid;
  v_task_id text;
begin
  if v_uid is null or p_object_name is null then
    return false;
  end if;

  v_parts := string_to_array(p_object_name, '/');
  if array_length(v_parts, 1) < 3 then
    return false;
  end if;

  v_owner_text := v_parts[1];
  v_task_id := v_parts[2];

  if v_owner_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_owner_id := v_owner_text::uuid;

  -- Direct owner always has full access
  if v_owner_id = v_uid then
    return true;
  end if;

  -- Shared Work task access (explicit 6-arg call avoids overload ambiguity)
  return exists (
    select 1
    from public.life_tasks t
    where t.id = v_task_id
      and t.user_id = v_owner_id
      and t.space_id = 'work'
      and (
        lifeos_internal.has_work_share_access(
          t.user_id,
          t.workstream_id,
          null,
          t.project_id,
          p_required_permission,
          'task'
        )
        or (
          p_required_permission = 'view'
          and lifeos_internal.has_work_task_dependency_view_access(t.user_id, t.id)
        )
      )
  );
end;
$$;

revoke all on function lifeos_internal.has_work_share_access(uuid, text, text, text, text, text) from public;
grant execute on function lifeos_internal.has_work_share_access(uuid, text, text, text, text, text) to authenticated;

revoke all on function lifeos_internal.can_access_task_attachment(text, text) from public;
grant execute on function lifeos_internal.can_access_task_attachment(text, text) to authenticated;

notify pgrst, 'reload schema';
