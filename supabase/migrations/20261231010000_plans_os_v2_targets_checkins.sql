-- Plans OS v2: extend plans + add goal_targets & goal_checkins + 38-table CAS sync allowlist + safe plan delete unlinking.
-- LOCAL MIGRATION FILE ONLY — apply via Supabase SQL Editor after reviewing.

-- ============================================================================
-- 1. EXTEND public.plans
-- ============================================================================
alter table public.plans
  add column if not exists why_statement text check (why_statement is null or length(why_statement) <= 2000),
  add column if not exists horizon text check (horizon is null or horizon in ('quarter', 'year', 'ambition')),
  add column if not exists cycle_label text check (cycle_label is null or length(cycle_label) <= 120),
  add column if not exists weekly_target_minutes integer check (weekly_target_minutes is null or (weekly_target_minutes >= 0 and weekly_target_minutes <= 10080)),
  add column if not exists is_favorite boolean not null default false,
  add column if not exists is_archived boolean not null default false;

create index if not exists plans_owner_horizon_idx
  on public.plans (user_id, horizon, is_archived)
  where horizon is not null;

-- ============================================================================
-- 2. CREATE public.goal_targets
-- ============================================================================
create table if not exists public.goal_targets (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null check (length(btrim(plan_id)) between 1 and 256),
  title text not null check (length(btrim(title)) between 1 and 300),
  kind text not null check (kind in ('number', 'currency', 'linked_project', 'linked_learning', 'habit_signal')),
  start_value numeric not null default 0,
  current_value numeric not null default 0,
  target_value numeric not null default 100,
  unit text check (unit is null or length(unit) <= 64),
  currency text check (currency is null or length(currency) <= 24),
  linked_project_id text,
  linked_learning_id text,
  linked_vault_id text,
  habit_signal_source text check (habit_signal_source is null or habit_signal_source in ('worship_prayers', 'worship_quran', 'worship_wird', 'health_workouts', 'focus_minutes')),
  habit_window_days integer check (habit_window_days is null or (habit_window_days between 1 and 365)),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, plan_id) references public.plans(user_id, id) on delete cascade
);

create index if not exists goal_targets_owner_plan_idx
  on public.goal_targets (user_id, plan_id, sort_order);

create index if not exists goal_targets_owner_vault_idx
  on public.goal_targets (user_id, linked_vault_id)
  where linked_vault_id is not null;

create index if not exists goal_targets_owner_project_idx
  on public.goal_targets (user_id, linked_project_id)
  where linked_project_id is not null;

alter table public.goal_targets enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'goal_targets' and policyname = 'own_rows'
  ) then
    create policy own_rows on public.goal_targets
      for all to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end $$;

drop policy if exists shared_goal_targets_select on public.goal_targets;
create policy shared_goal_targets_select
  on public.goal_targets
  for select to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'view'));

drop policy if exists shared_goal_targets_insert on public.goal_targets;
create policy shared_goal_targets_insert
  on public.goal_targets
  for insert to authenticated
  with check (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

drop policy if exists shared_goal_targets_update on public.goal_targets;
create policy shared_goal_targets_update
  on public.goal_targets
  for update to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'))
  with check (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

drop policy if exists shared_goal_targets_delete on public.goal_targets;
create policy shared_goal_targets_delete
  on public.goal_targets
  for delete to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

grant select, insert, update, delete on public.goal_targets to authenticated;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'lifeos_track_version'
      and tgrelid = 'public.goal_targets'::regclass
  ) then
    create trigger lifeos_track_version
      after insert or update or delete on public.goal_targets
      for each row execute function lifeos_internal.track_entity_version();
  end if;
end $$;

-- ============================================================================
-- 3. CREATE public.goal_checkins
-- ============================================================================
create table if not exists public.goal_checkins (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null check (length(btrim(plan_id)) between 1 and 256),
  log_date date not null,
  kind text not null default 'checkin' check (kind in ('checkin', 'proof', 'focus')),
  health_status text check (health_status is null or health_status in ('on_track', 'at_risk', 'off_track')),
  progress_percent integer check (progress_percent is null or (progress_percent between 0 and 100)),
  step_title text check (step_title is null or length(step_title) <= 300),
  note text not null default '' check (length(note) <= 4000),
  duration_minutes integer check (duration_minutes is null or (duration_minutes >= 0 and duration_minutes <= 1440)),
  points_awarded integer check (points_awarded is null or (points_awarded >= 0 and points_awarded <= 10000)),
  created_at timestamptz not null default now(),
  foreign key (user_id, plan_id) references public.plans(user_id, id) on delete cascade
);

create index if not exists goal_checkins_owner_plan_date_idx
  on public.goal_checkins (user_id, plan_id, log_date desc, created_at desc);

create index if not exists goal_checkins_owner_date_idx
  on public.goal_checkins (user_id, log_date desc);

alter table public.goal_checkins enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'goal_checkins' and policyname = 'own_rows'
  ) then
    create policy own_rows on public.goal_checkins
      for all to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end $$;

drop policy if exists shared_goal_checkins_select on public.goal_checkins;
create policy shared_goal_checkins_select
  on public.goal_checkins
  for select to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'view'));

drop policy if exists shared_goal_checkins_insert on public.goal_checkins;
create policy shared_goal_checkins_insert
  on public.goal_checkins
  for insert to authenticated
  with check (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

drop policy if exists shared_goal_checkins_update on public.goal_checkins;
create policy shared_goal_checkins_update
  on public.goal_checkins
  for update to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'))
  with check (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

drop policy if exists shared_goal_checkins_delete on public.goal_checkins;
create policy shared_goal_checkins_delete
  on public.goal_checkins
  for delete to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

grant select, insert, update, delete on public.goal_checkins to authenticated;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'lifeos_track_version'
      and tgrelid = 'public.goal_checkins'::regclass
  ) then
    create trigger lifeos_track_version
      after insert or update or delete on public.goal_checkins
      for each row execute function lifeos_internal.track_entity_version();
  end if;
end $$;

-- ============================================================================
-- 4. UNIFIED CAS SYNC ALLOWLIST (38 TABLES) + SAFE PLAN DELETE UNLINKING
--    Preserves all 36 existing tables from 20261229020000 and adds
--    goal_targets and goal_checkins right after plan_milestones.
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
    'life_tasks','projects','plans','plan_milestones','goal_targets','goal_checkins','workout_schedules','day_plans',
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
    if p_table='plans' then
      update public.life_tasks
        set plan_id = null,
            milestone_id = null,
            source_type = case when source_type = 'plan' then 'manual' else source_type end,
            source_id = case when source_type = 'plan' and source_id = p_id then null else source_id end
        where user_id = uid and plan_id = p_id;
      update public.learning_items
        set goal_plan_id = null
        where user_id = uid and goal_plan_id = p_id;
      update public.finance_vaults
        set linked_plan_id = null
        where user_id = uid and linked_plan_id = p_id;
      update public.finance_wishlist
        set linked_plan_id = null,
            linked_milestone_id = null
        where user_id = uid and linked_plan_id = p_id;
      delete from public.goal_targets where user_id = uid and plan_id = p_id;
      delete from public.goal_checkins where user_id = uid and plan_id = p_id;
      delete from public.plan_milestones where user_id = uid and plan_id = p_id;
    end if;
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
    'life_tasks','projects','plans','plan_milestones','goal_targets','goal_checkins','workout_schedules','day_plans',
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
-- 5. REALTIME PUBLICATION (idempotent)
-- ============================================================================
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['goal_targets', 'goal_checkins'] loop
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
