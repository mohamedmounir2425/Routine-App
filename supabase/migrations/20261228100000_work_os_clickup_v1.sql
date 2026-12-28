-- Work OS ClickUp v1 (Phase 1 + Phase 2):
-- Adds workstreams table with RLS + CAS sync tracking, extends life_tasks and projects
-- with additive nullable columns and IN_REVIEW status, and updates sync allowlists.

-- ============================================================================
-- 1. WORKSTREAMS TABLE (Full-Time / Part-Time / Freelance / Personal)
-- ============================================================================
create table if not exists public.workstreams (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  engagement_type text not null default 'full_time' check (
    engagement_type in ('full_time', 'part_time', 'freelance', 'personal')
  ),
  color text not null default '#7b68ee' check (length(btrim(color)) between 1 and 32),
  icon text check (icon is null or length(icon) <= 32),
  hourly_rate numeric check (hourly_rate is null or hourly_rate >= 0),
  currency text check (currency is null or length(currency) <= 16),
  weekly_target_hours numeric check (weekly_target_hours is null or weekly_target_hours >= 0),
  sort_order double precision not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workstreams_owner_order_idx
  on public.workstreams(user_id, sort_order);

alter table public.workstreams enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'workstreams' and policyname = 'own_rows'
  ) then
    create policy own_rows on public.workstreams
      for all to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end $$;

grant select, insert, update, delete on public.workstreams to authenticated;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'lifeos_track_version'
      and tgrelid = 'public.workstreams'::regclass
  ) then
    create trigger lifeos_track_version
      after insert or update or delete on public.workstreams
      for each row execute function lifeos_internal.track_entity_version();
  end if;
end $$;

-- ============================================================================
-- 2. EXTEND LIFE_TASKS (IN_REVIEW status + ClickUp metadata)
-- ============================================================================
do $$
declare
  constraint_rec record;
begin
  for constraint_rec in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.life_tasks'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%WAITING%'
  loop
    execute format('alter table public.life_tasks drop constraint %I', constraint_rec.conname);
  end loop;
end $$;

alter table public.life_tasks
  add constraint life_tasks_status_check
    check (status in ('TODO', 'IN_PROGRESS', 'WAITING', 'IN_REVIEW', 'DONE'));

alter table public.life_tasks
  add column if not exists workstream_id text,
  add column if not exists start_date date,
  add column if not exists board_order double precision,
  add column if not exists subtasks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(subtasks) = 'array');

create index if not exists life_tasks_owner_workstream_idx
  on public.life_tasks(user_id, workstream_id)
  where workstream_id is not null;

-- ============================================================================
-- 3. EXTEND PROJECTS (Workstream link + Timeline/Billing fields)
-- ============================================================================
alter table public.projects
  add column if not exists workstream_id text,
  add column if not exists start_date date,
  add column if not exists color text,
  add column if not exists hourly_rate numeric check (hourly_rate is null or hourly_rate >= 0);

create index if not exists projects_owner_workstream_idx
  on public.projects(user_id, workstream_id)
  where workstream_id is not null;

-- ============================================================================
-- 4. UPDATE CAS SYNC MUTATION & SNAPSHOT ALLOWLISTS
--    Preserves all 28 existing tables + strictly owner-scoped share_grants.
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
    'workstreams'
  ])) then
    raise exception 'Unsupported entity' using errcode='22023';
  end if;
  if p_id is null or length(p_id)=0 or length(p_id)>512 or p_action is null or p_action not in ('read','upsert','delete') then
    raise exception 'Invalid operation' using errcode='22023';
  end if;
  owner_column := case when p_table='profiles' then 'id' else 'user_id' end;
  if p_table='profiles' and p_id<>uid::text then raise exception 'Profile ownership mismatch' using errcode='42501'; end if;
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
    if p_table='workstreams' then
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
      raise exception 'Unknown or generated payload column' using errcode='22023';
    end if;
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
    'workstreams'
  ] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by id),''[]''::jsonb) from public.%I r where %I=$1',t,case when t='profiles' then 'id' else 'user_id' end) into rows using uid;
    result:=jsonb_set(result,array[t],rows);
  end loop;
  select coalesce(jsonb_agg(to_jsonb(v) order by id),'[]'::jsonb) into versions from public.sync_entity_versions v where user_id=uid;
  return jsonb_build_object('tables',result,'versions',versions);
end $$;

notify pgrst, 'reload schema';
