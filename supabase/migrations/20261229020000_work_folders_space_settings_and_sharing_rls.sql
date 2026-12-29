-- Work ClickUp Upgrade:
-- 1) Space (workstreams) settings: description, default_permission, is_private
-- 2) New work_folders hierarchy entity (Space -> optional Folder -> List/Project -> Task)
-- 3) folder_id column on projects
-- 4) Unified 36-table CAS sync allowlists (apply_sync_mutation & read_sync_snapshot)
-- 5) Work Sharing & Permissions RLS (workstream_id & folder_id on share_grants)
--    strictly isolated to space_id = 'work'; share_grants_privacy_guard remains intact!
--
-- LOCAL MIGRATION FILE ONLY — apply via Supabase SQL Editor after reviewing.

-- ============================================================================
-- 1. EXTEND public.workstreams
-- ============================================================================
alter table public.workstreams
  add column if not exists description text check (description is null or length(description) <= 2000),
  add column if not exists default_permission text check (default_permission is null or default_permission in ('full_edit', 'edit', 'view')),
  add column if not exists is_private boolean not null default false;

-- ============================================================================
-- 2. CREATE public.work_folders
-- ============================================================================
create table if not exists public.work_folders (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  workstream_id text not null check (length(btrim(workstream_id)) between 1 and 256),
  name text not null check (length(btrim(name)) between 1 and 200),
  description text check (description is null or length(description) <= 2000),
  color text not null default '#7b68ee' check (length(btrim(color)) between 3 and 32),
  icon text check (icon is null or length(icon) <= 32),
  is_favorite boolean not null default false,
  is_private boolean not null default false,
  is_archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists work_folders_owner_ws_idx
  on public.work_folders (user_id, workstream_id, sort_order);

alter table public.work_folders enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'work_folders' and policyname = 'own_rows'
  ) then
    create policy own_rows on public.work_folders
      for all to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end $$;

grant select, insert, update, delete on public.work_folders to authenticated;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'lifeos_track_version'
      and tgrelid = 'public.work_folders'::regclass
  ) then
    create trigger lifeos_track_version
      after insert or update or delete on public.work_folders
      for each row execute function lifeos_internal.track_entity_version();
  end if;
end $$;

-- ============================================================================
-- 3. ADD folder_id ON public.projects
-- ============================================================================
alter table public.projects
  add column if not exists folder_id text check (folder_id is null or length(btrim(folder_id)) between 1 and 256);

create index if not exists projects_user_folder_idx
  on public.projects (user_id, folder_id)
  where folder_id is not null;

-- ============================================================================
-- 4. UNIFIED CAS SYNC ALLOWLIST (36 TABLES)
-- ============================================================================
create or replace function lifeos_internal.apply_sync_mutation(
  p_table text, p_id text, p_action text, p_data jsonb, p_expected_revision bigint, p_operation_id text
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  uid uuid := auth.uid();
  meta public.sync_entity_versions%rowtype;
  current_row jsonb;
  owner_column text;
  payload jsonb;
  cols text; assignments text; request_hash text;
begin
  if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_table is null or not (p_table = any(array[
    'profiles','workout_logs','custom_routines','weekly_schedule','azkar_logs',
    'life_tasks','projects','plans','plan_milestones','workout_schedules','day_plans',
    'recipes','household_items','inventory_items','shopping_items','stock_receipts','share_grants',
    'health_records',
    'worship_settings','prayer_daily_logs','worship_seasons','wird_targets','wird_logs',
    'quran_hifz_tracker','quran_logs','learning_items','learning_logs',
    'workstreams','work_folders','calendar_view_configs','gantt_view_configs',
    'finance_profiles','finance_commitments','finance_vaults','finance_wishlist','finance_transactions'
  ])) then
    raise exception 'Unsupported entity' using errcode='22023';
  end if;
  if p_id is null or length(p_id)=0 or length(p_id)>512 or p_action is null or p_action not in ('read','upsert','delete') then
    raise exception 'Invalid operation' using errcode='22023';
  end if;
  owner_column := case when p_table='profiles' then 'id' else 'user_id' end;
  if p_table='profiles' and p_id<>uid::text then raise exception 'Profile ownership mismatch' using errcode='42501'; end if;
  if p_table='finance_profiles' and p_id<>uid::text then raise exception 'Finance profile ownership mismatch' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select * into meta from public.sync_entity_versions
    where user_id=uid and entity_table=p_table and entity_id=p_id for update;
  execute format('select to_jsonb(r) from public.%I r where id::text=$1 and %I=$2',p_table,owner_column)
    into current_row using p_id,uid;
  if p_action='read' then
    return jsonb_build_object('status','read','revision',coalesce(meta.revision,0),'deleted',current_row is null,'row',current_row);
  end if;
  if p_expected_revision is null or p_expected_revision<0 or p_operation_id is null or length(p_operation_id)<1 or length(p_operation_id)>128 then
    raise exception 'Expected revision and operation ID required' using errcode='22023';
  end if;
  request_hash := encode(sha256(convert_to(jsonb_build_object('action',p_action,'data',p_data)::text,'UTF8')),'hex');
  if meta.last_operation_id=p_operation_id then
    if meta.last_request_hash<>request_hash then raise exception 'Operation ID reused for different data' using errcode='22023'; end if;
    return jsonb_build_object('status','applied','revision',meta.revision,'deleted',meta.deleted,'row',current_row);
  end if;
  if p_action='delete' and meta.deleted then
    return jsonb_build_object('status','applied','revision',meta.revision,'deleted',true,'row',null);
  end if;
  if coalesce(meta.revision,0)<>p_expected_revision then
    return jsonb_build_object('status','conflict','revision',coalesce(meta.revision,0),'deleted',current_row is null,'row',current_row);
  end if;
  if current_row is not null and meta.revision is null then raise exception 'Missing revision metadata'; end if;
  perform set_config('lifeos.operation_id',p_operation_id,true);
  perform set_config('lifeos.request_hash',request_hash,true);
  if p_action='delete' then
    if p_table='profiles' then raise exception 'Delete account through Auth, not profile sync' using errcode='22023'; end if;
    if p_table='projects' then delete from public.life_tasks where user_id=uid and project_id=p_id; end if;
    if p_table='plans' then delete from public.life_tasks where user_id=uid and plan_id=p_id; end if;
    if p_table='work_folders' then
      update public.projects set folder_id=null where user_id=uid and folder_id=p_id;
    end if;
    if p_table='workstreams' then
      update public.projects
        set folder_id=null
        where user_id=uid
          and folder_id in (select id from public.work_folders where user_id=uid and workstream_id=p_id);
      delete from public.work_folders where user_id=uid and workstream_id=p_id;
      update public.projects set workstream_id=null where user_id=uid and workstream_id=p_id;
      update public.life_tasks set workstream_id=null where user_id=uid and workstream_id=p_id;
    end if;
    execute format('delete from public.%I where id::text=$1 and %I=$2',p_table,owner_column) using p_id,uid;
    if current_row is null then
      insert into public.sync_entity_versions as v(user_id,entity_table,entity_id,revision,deleted,last_operation_id,last_request_hash)
      values(uid,p_table,p_id,1,true,p_operation_id,request_hash)
      on conflict(user_id,entity_table,entity_id) do update set revision=v.revision+1,deleted=true,
        updated_at=clock_timestamp(),last_operation_id=p_operation_id,last_request_hash=request_hash;
    end if;
  else
    if p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'Object payload required' using errcode='22023'; end if;
    if p_data ? 'id' and p_data->>'id' is distinct from p_id then raise exception 'Entity ID mismatch' using errcode='22023'; end if;
    if p_table<>'profiles' and p_data ? 'user_id' and p_data->>'user_id' is distinct from uid::text then raise exception 'Ownership mismatch' using errcode='42501'; end if;
    payload := p_data || jsonb_build_object('id',p_id,owner_column,uid::text);
    if exists(select 1 from jsonb_object_keys(payload) k where not exists(
      select 1 from pg_attribute a where a.attrelid=format('public.%I',p_table)::regclass
        and a.attname=k and a.attnum>0 and not a.attisdropped and a.attgenerated='')) then
      raise exception 'Unknown or generated payload column' using errcode='22023'; end if;
    if current_row is null then
      select string_agg(format('%I',k),',') into cols from jsonb_object_keys(payload) k;
      execute format('insert into public.%I(%s) select %s from jsonb_populate_record(null::public.%I,$1)',p_table,cols,cols,p_table) using payload;
    else
      select string_agg(format('%I=src.%I',k,k),',') into assignments from jsonb_object_keys(payload) k where k not in ('id','user_id');
      if assignments is null then raise exception 'No mutable fields' using errcode='22023'; end if;
      execute format('update public.%I dst set %s from jsonb_populate_record(null::public.%I,$1) src where dst.id::text=$2 and dst.%I=$3',p_table,assignments,p_table,owner_column) using payload,p_id,uid;
    end if;
  end if;
  select * into meta from public.sync_entity_versions where user_id=uid and entity_table=p_table and entity_id=p_id;
  execute format('select to_jsonb(r) from public.%I r where id::text=$1 and %I=$2',p_table,owner_column) into current_row using p_id,uid;
  return jsonb_build_object('status','applied','revision',meta.revision,'deleted',meta.deleted,'row',current_row);
end $$;

create or replace function lifeos_internal.read_sync_snapshot()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t text; rows jsonb; result jsonb:='{}'; versions jsonb;
begin
  if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  foreach t in array array[
    'profiles','workout_logs','custom_routines','weekly_schedule','azkar_logs',
    'life_tasks','projects','plans','plan_milestones','workout_schedules','day_plans',
    'recipes','household_items','inventory_items','shopping_items','stock_receipts','share_grants',
    'health_records',
    'worship_settings','prayer_daily_logs','worship_seasons','wird_targets','wird_logs',
    'quran_hifz_tracker','quran_logs','learning_items','learning_logs',
    'workstreams','work_folders','calendar_view_configs','gantt_view_configs',
    'finance_profiles','finance_commitments','finance_vaults','finance_wishlist','finance_transactions'
  ] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by id),''[]''::jsonb) from public.%I r where %I=$1',t,case when t='profiles' then 'id' else 'user_id' end) into rows using uid;
    result:=jsonb_set(result,array[t],rows);
  end loop;
  select coalesce(jsonb_agg(to_jsonb(v) order by id),'[]'::jsonb) into versions from public.sync_entity_versions v where user_id=uid;
  return jsonb_build_object('tables',result,'versions',versions);
end $$;

-- ============================================================================
-- 5. EXTEND public.share_grants FOR WORK SHARING (PRIVACY GUARD UNTOUCHED!)
-- ============================================================================
alter table public.share_grants
  add column if not exists workstream_id text check (workstream_id is null or length(btrim(workstream_id)) between 1 and 256),
  add column if not exists folder_id text check (folder_id is null or length(btrim(folder_id)) between 1 and 256);

create unique index if not exists share_grants_workstream_user_active_uk
  on public.share_grants (invited_by_user_id, workstream_id, shared_with_user_id)
  where workstream_id is not null and shared_with_user_id is not null and status in ('pending', 'accepted');

create unique index if not exists share_grants_workstream_email_active_uk
  on public.share_grants (invited_by_user_id, workstream_id, lower(invited_email))
  where workstream_id is not null and invited_email is not null and status in ('pending', 'accepted');

create unique index if not exists share_grants_folder_user_active_uk
  on public.share_grants (invited_by_user_id, folder_id, shared_with_user_id)
  where folder_id is not null and shared_with_user_id is not null and status in ('pending', 'accepted');

create unique index if not exists share_grants_folder_email_active_uk
  on public.share_grants (invited_by_user_id, folder_id, lower(invited_email))
  where folder_id is not null and invited_email is not null and status in ('pending', 'accepted');

create unique index if not exists share_grants_work_project_user_active_uk
  on public.share_grants (invited_by_user_id, project_id, shared_with_user_id)
  where project_id is not null and user_space_id is null and shared_with_user_id is not null and status in ('pending', 'accepted');

create unique index if not exists share_grants_work_project_email_active_uk
  on public.share_grants (invited_by_user_id, project_id, lower(invited_email))
  where project_id is not null and user_space_id is null and invited_email is not null and status in ('pending', 'accepted');

create index if not exists share_grants_work_lookup_idx
  on public.share_grants (shared_with_user_id, status)
  where user_space_id is null and (workstream_id is not null or folder_id is not null or project_id is not null);

-- ============================================================================
-- 6. RLS HELPER: lifeos_internal.has_work_share_access
--    Strictly evaluates entity-level work grants (user_space_id is null).
-- ============================================================================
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
            where pr.id = p_project_id
              and pr.user_id = p_owner_id
              and pr.space_id = 'work'
              and pr.workstream_id = sg.workstream_id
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

-- ============================================================================
-- 7. GRANULAR RLS POLICIES (ISOLATED TO workstreams / work_folders / space_id='work')
-- ============================================================================
-- workstreams
drop policy if exists shared_work_workstreams_select on public.workstreams;
create policy shared_work_workstreams_select
  on public.workstreams
  for select to authenticated
  using (lifeos_internal.has_work_share_access(user_id, id, null, null, 'view'));

drop policy if exists shared_work_workstreams_update on public.workstreams;
create policy shared_work_workstreams_update
  on public.workstreams
  for update to authenticated
  using (lifeos_internal.has_work_share_access(user_id, id, null, null, 'edit'))
  with check (lifeos_internal.has_work_share_access(user_id, id, null, null, 'edit'));

-- work_folders
drop policy if exists shared_work_folders_select on public.work_folders;
create policy shared_work_folders_select
  on public.work_folders
  for select to authenticated
  using (lifeos_internal.has_work_share_access(user_id, workstream_id, id, null, 'view'));

drop policy if exists shared_work_folders_insert on public.work_folders;
create policy shared_work_folders_insert
  on public.work_folders
  for insert to authenticated
  with check (lifeos_internal.has_work_share_access(user_id, workstream_id, null, null, 'edit'));

drop policy if exists shared_work_folders_update on public.work_folders;
create policy shared_work_folders_update
  on public.work_folders
  for update to authenticated
  using (lifeos_internal.has_work_share_access(user_id, workstream_id, id, null, 'edit'))
  with check (lifeos_internal.has_work_share_access(user_id, workstream_id, id, null, 'edit'));

drop policy if exists shared_work_folders_delete on public.work_folders;
create policy shared_work_folders_delete
  on public.work_folders
  for delete to authenticated
  using (lifeos_internal.has_work_share_access(user_id, workstream_id, id, null, 'edit'));

-- projects (strictly space_id = 'work')
drop policy if exists shared_work_projects_select on public.projects;
create policy shared_work_projects_select
  on public.projects
  for select to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, id, 'view')
  );

drop policy if exists shared_work_projects_insert on public.projects;
create policy shared_work_projects_insert
  on public.projects
  for insert to authenticated
  with check (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, null, 'edit')
  );

drop policy if exists shared_work_projects_update on public.projects;
create policy shared_work_projects_update
  on public.projects
  for update to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, id, 'edit')
  )
  with check (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, id, 'edit')
  );

drop policy if exists shared_work_projects_delete on public.projects;
create policy shared_work_projects_delete
  on public.projects
  for delete to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, folder_id, id, 'edit')
  );

-- life_tasks (strictly space_id = 'work')
drop policy if exists shared_work_life_tasks_select on public.life_tasks;
create policy shared_work_life_tasks_select
  on public.life_tasks
  for select to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'view')
  );

drop policy if exists shared_work_life_tasks_insert on public.life_tasks;
create policy shared_work_life_tasks_insert
  on public.life_tasks
  for insert to authenticated
  with check (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'edit')
  );

drop policy if exists shared_work_life_tasks_update on public.life_tasks;
create policy shared_work_life_tasks_update
  on public.life_tasks
  for update to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'edit')
  )
  with check (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'edit')
  );

drop policy if exists shared_work_life_tasks_delete on public.life_tasks;
create policy shared_work_life_tasks_delete
  on public.life_tasks
  for delete to authenticated
  using (
    space_id = 'work'
    and lifeos_internal.has_work_share_access(user_id, workstream_id, null, project_id, 'edit')
  );

-- ============================================================================
-- 8. REALTIME PUBLICATION (idempotent)
-- ============================================================================
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['workstreams', 'work_folders', 'projects', 'life_tasks'] loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end $$;

notify pgrst, 'reload schema';
