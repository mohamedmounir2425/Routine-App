-- Work ClickUp Polish: Checklists + Task Attachments (Metadata & Private Storage Bucket)
-- No Base64 in Postgres or Dexie. Images are client-compressed before upload.
--
-- LOCAL MIGRATION FILE ONLY — run in Supabase SQL Editor after:
--   1) 20261229010000_work_clickup_favorites_and_project_archive.sql
--   2) 20261229020000_work_folders_space_settings_and_sharing_rls.sql

-- ============================================================================
-- 1. ADD checklists & attachments JSONB METADATA COLUMNS ON public.life_tasks
-- ============================================================================
alter table public.life_tasks
  add column if not exists checklists jsonb not null default '[]'::jsonb,
  add column if not exists attachments jsonb not null default '[]'::jsonb;

-- ============================================================================
-- 2. CREATE PRIVATE STORAGE BUCKET: task-attachments (5 MB max per object)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('task-attachments', 'task-attachments', false, 5242880)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880;

-- ============================================================================
-- 3. STORAGE RLS HELPER: lifeos_internal.can_access_task_attachment
--    Object key format: <owner_uuid>/<task_id>/<attachment_id>.<ext>
-- ============================================================================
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

  -- Shared Work task access via existing share_grants helper
  return exists (
    select 1
    from public.life_tasks t
    where t.id = v_task_id
      and t.user_id = v_owner_id
      and t.space_id = 'work'
      and lifeos_internal.has_work_share_access(
        t.user_id,
        t.workstream_id,
        null,
        t.project_id,
        p_required_permission
      )
  );
end;
$$;

revoke all on function lifeos_internal.can_access_task_attachment(text, text) from public;
grant execute on function lifeos_internal.can_access_task_attachment(text, text) to authenticated;

-- ============================================================================
-- 4. STORAGE OBJECT POLICIES (bucket_id = 'task-attachments')
-- ============================================================================
drop policy if exists task_attachments_select on storage.objects;
create policy task_attachments_select
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'task-attachments'
    and lifeos_internal.can_access_task_attachment(name, 'view')
  );

drop policy if exists task_attachments_insert on storage.objects;
create policy task_attachments_insert
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'task-attachments'
    and lifeos_internal.can_access_task_attachment(name, 'edit')
  );

drop policy if exists task_attachments_update on storage.objects;
create policy task_attachments_update
  on storage.objects
  for update to authenticated
  using (
    bucket_id = 'task-attachments'
    and lifeos_internal.can_access_task_attachment(name, 'edit')
  )
  with check (
    bucket_id = 'task-attachments'
    and lifeos_internal.can_access_task_attachment(name, 'edit')
  );

drop policy if exists task_attachments_delete on storage.objects;
create policy task_attachments_delete
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'task-attachments'
    and lifeos_internal.can_access_task_attachment(name, 'edit')
  );

notify pgrst, 'reload schema';
