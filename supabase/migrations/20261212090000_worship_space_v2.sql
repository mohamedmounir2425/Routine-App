-- Group 5: Worship Space v2 (Personal 100%, RLS + CAS Sync Protocol)
-- Tables: worship_settings, prayer_daily_logs, worship_seasons, wird_targets,
--         wird_logs, quran_hifz_tracker, quran_logs, learning_items, learning_logs

-- 1. WORSHIP_SETTINGS (1:1 per user)
create table public.worship_settings (
  id text primary key check (length(id) between 1 and 128),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  prayer_city text not null default 'cairo',
  prayer_latitude numeric not null default 30.0444,
  prayer_longitude numeric not null default 31.2357,
  calculation_method text not null default 'Egyptian' check (calculation_method in ('Egyptian', 'UmmAlQura', 'Dubai')),
  quran_daily_goal_pages int not null default 4 check (quran_daily_goal_pages > 0),
  quran_current_surah smallint not null default 2 check (quran_current_surah between 1 and 114),
  quran_current_ayah int not null default 1 check (quran_current_ayah >= 1),
  quran_current_page int not null default 2 check (quran_current_page between 1 and 604),
  tasbeeh_fullscreen_tap boolean not null default true,
  tasbeeh_vibrate_every int not null default 33 check (tasbeeh_vibrate_every >= 1),
  hide_charity_amounts boolean not null default true,
  streak_freeze_count int not null default 0 check (streak_freeze_count >= 0),
  updated_at timestamptz not null default now(),
  check (id = user_id::text)
);

-- 2. PRAYER_DAILY_LOG (3NF)
create table public.prayer_daily_logs (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  prayer_code text not null check (prayer_code in (
    'fajr','dhuhr','asr','maghrib','isha',
    'sunnah_fajr','sunnah_dhuhr','sunnah_dhuhr_after','sunnah_asr','sunnah_maghrib','sunnah_isha',
    'duha','witr','qiyam','taraweeh'
  )),
  status text not null check (status in ('in_jamaah','on_time','late','missed')),
  completed_at timestamptz not null default now(),
  unique (user_id, log_date, prayer_code)
);
create index prayer_daily_logs_owner_date_idx on public.prayer_daily_logs(user_id, log_date);

-- 3. WORSHIP_SEASON
create table public.worship_seasons (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 200),
  season_type text not null check (season_type in ('rajab','shaban','ramadan','dhul_hijjah','custom')),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  khatma_target_count int not null default 1 check (khatma_target_count >= 1),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);
create index worship_seasons_owner_active_idx on public.worship_seasons(user_id, is_active);

-- 4. WIRD_TARGET
create table public.wird_targets (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  season_id text references public.worship_seasons(id) on delete cascade,
  kind text not null check (kind in ('azkar_pack','tasbeeh','charity','good_deed','fasting')),
  code_or_key text not null,
  title text not null check (length(btrim(title)) between 1 and 300),
  time_slot text not null check (time_slot in ('fajr_morning','daytime','before_maghrib','evening_night','anytime')),
  schedule_scope text not null check (schedule_scope in ('daily','friday','mon_thu','white_days','season_only')),
  target_count int not null check (target_count > 0),
  min_target int not null check (min_target >= 1 and min_target <= target_count),
  sort_order int not null default 0,
  is_active boolean not null default true
);
create index wird_targets_owner_idx on public.wird_targets(user_id, is_active, sort_order);

-- 5. WIRD_LOG
create table public.wird_logs (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  wird_id text references public.wird_targets(id) on delete set null,
  log_date date not null,
  completed_count int not null default 0 check (completed_count >= 0),
  duration_seconds int not null default 0 check (duration_seconds >= 0),
  charity_amount numeric check (charity_amount is null or charity_amount > 0),
  note text,
  operation_id text not null check (length(operation_id) between 1 and 256),
  completed_at timestamptz not null default now(),
  unique (user_id, operation_id)
);
create index wird_logs_owner_date_idx on public.wird_logs(user_id, log_date);

-- 6. QURAN_HIFZ_TRACKER
create table public.quran_hifz_tracker (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  surah_number smallint not null check (surah_number between 1 and 114),
  from_ayah int not null check (from_ayah >= 1),
  to_ayah int not null check (to_ayah >= from_ayah),
  from_page int not null check (from_page between 1 and 604),
  to_page int not null check (to_page between 1 and 604 and to_page >= from_page),
  strength_level smallint not null default 2 check (strength_level between 1 and 5),
  interval_days int not null default 1 check (interval_days > 0),
  last_reviewed_at timestamptz,
  next_review_date date not null,
  memorized_at date not null
);
create index quran_hifz_owner_review_idx on public.quran_hifz_tracker(user_id, next_review_date);

-- 7. QURAN_LOG
create table public.quran_logs (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  season_id text references public.worship_seasons(id) on delete set null,
  hifz_tracker_id text references public.quran_hifz_tracker(id) on delete set null,
  log_date date not null,
  activity_type text not null check (activity_type in ('hifz','revision','tilawah')),
  surah_number smallint check (surah_number is null or surah_number between 1 and 114),
  from_ayah int check (from_ayah is null or from_ayah >= 1),
  to_ayah int check (to_ayah is null or to_ayah >= 1),
  from_page int check (from_page is null or from_page between 1 and 604),
  to_page int check (to_page is null or to_page between 1 and 604),
  pages_count numeric not null default 0 check (pages_count >= 0),
  quality_rating text check (quality_rating is null or quality_rating in ('solid','good','needs_review')),
  note text,
  created_at timestamptz not null default now()
);
create index quran_logs_owner_date_idx on public.quran_logs(user_id, log_date);

-- 8. LEARNING_ITEM
create table public.learning_items (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  space_id text not null default 'worship',
  goal_plan_id text,
  item_type text not null check (item_type in ('course','book')),
  title text not null check (length(btrim(title)) between 1 and 300),
  author_or_teacher text,
  total_units int not null check (total_units > 0),
  completed_units int not null default 0 check (completed_units >= 0 and completed_units <= total_units),
  unit_label text not null check (unit_label in ('lesson','lecture','page','chapter')),
  status text not null default 'active' check (status in ('active','later','completed','archived')),
  target_daily_units numeric not null default 1 check (target_daily_units > 0),
  last_studied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learning_items_owner_space_idx on public.learning_items(user_id, space_id, status);

-- 9. LEARNING_LOG
create table public.learning_logs (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  learning_item_id text not null references public.learning_items(id) on delete cascade,
  log_date date not null,
  units_completed int not null check (units_completed > 0),
  reflection_note text,
  logged_at timestamptz not null default now()
);
create index learning_logs_owner_item_idx on public.learning_logs(user_id, learning_item_id, log_date);

-- Enable Personal RLS + Version Tracking Trigger on all 9 tables
do $$
declare
  t text;
begin
  foreach t in array array[
    'worship_settings', 'prayer_daily_logs', 'worship_seasons',
    'wird_targets', 'wird_logs', 'quran_hifz_tracker',
    'quran_logs', 'learning_items', 'learning_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format(
      'create policy own_%I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t, t
    );
    execute format(
      'create trigger lifeos_track_version after insert or update or delete on public.%I for each row execute function lifeos_internal.track_entity_version()',
      t
    );
  end loop;
end $$;

-- Update CAS sync mutation allowlist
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
    'recipes','inventory_items','shopping_items','stock_receipts','health_records',
    'worship_settings','prayer_daily_logs','worship_seasons','wird_targets','wird_logs',
    'quran_hifz_tracker','quran_logs','learning_items','learning_logs'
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

-- Update read_sync_snapshot to include the 9 worship tables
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
    'recipes','inventory_items','shopping_items','stock_receipts','health_records',
    'worship_settings','prayer_daily_logs','worship_seasons','wird_targets','wird_logs',
    'quran_hifz_tracker','quran_logs','learning_items','learning_logs'
  ] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by id),''[]''::jsonb) from public.%I r where %I=$1',t,case when t='profiles' then 'id' else 'user_id' end) into rows using uid;
    result:=jsonb_set(result,array[t],rows);
  end loop;
  select coalesce(jsonb_agg(to_jsonb(v) order by id),'[]'::jsonb) into versions from public.sync_entity_versions v where user_id=uid;
  return jsonb_build_object('tables',result,'versions',versions);
end $$;

notify pgrst, 'reload schema';
