-- Quick Notes Phase 2: Cloud Sync (public.quick_notes) + Private Storage Bucket (quick-note-images)
-- LOCAL MIGRATION FILE ONLY — DO NOT execute automatically.
-- Apply in Supabase SQL Editor after:
--   20261231010000_plans_os_v2_targets_checkins.sql

-- ============================================================================
-- 1. CREATE public.quick_notes
-- ============================================================================
create table if not exists public.quick_notes (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '' check (length(title) <= 500),
  content text not null default '' check (length(content) <= 50000),
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 10),
  color text not null default 'default' check (color in ('default', 'amber', 'emerald', 'sky', 'violet', 'rose')),
  is_pinned boolean not null default false,
  is_archived boolean not null default false,
  space_id text check (
    space_id is null
    or space_id in ('work', 'home', 'health', 'worship', 'plans', 'finance', 'marsa', 'today', 'calendar', 'progress', 'settings')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists quick_notes_owner_active_idx
  on public.quick_notes (user_id, is_archived, is_pinned desc, updated_at desc);

create index if not exists quick_notes_owner_updated_idx
  on public.quick_notes (user_id, updated_at desc);

-- ============================================================================
-- 2. STRICT OWNER-ONLY RLS + CAS-ONLY WRITES + VERSION/TOMBSTONE TRIGGER
--    Writes go strictly through lifeos_internal.apply_sync_mutation so
--    sync_entity_versions tombstones can never be bypassed.
-- ============================================================================
alter table public.quick_notes enable row level security;
revoke all on public.quick_notes from anon, authenticated;
grant select on public.quick_notes to authenticated;

drop policy if exists own_quick_notes on public.quick_notes;
create policy own_quick_notes
  on public.quick_notes
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists lifeos_track_version on public.quick_notes;
create trigger lifeos_track_version
  after insert or update or delete on public.quick_notes
  for each row execute function lifeos_internal.track_entity_version();

-- ============================================================================
-- 3. PRIVATE STORAGE BUCKET: quick-note-images (2 MB max per object)
--    Dedicated bucket (separate from task-attachments so task orphan sweeps
--    never touch Quick Notes images). Path format: <user_id>/<note_id>/<file>
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'quick-note-images',
  'quick-note-images',
  false,
  2097152,
  array['image/webp', 'image/jpeg', 'image/png', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists quick_note_images_owner_select on storage.objects;
create policy quick_note_images_owner_select
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'quick-note-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) >= 2
  );

drop policy if exists quick_note_images_owner_insert on storage.objects;
create policy quick_note_images_owner_insert
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'quick-note-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) >= 2
  );

drop policy if exists quick_note_images_owner_update on storage.objects;
create policy quick_note_images_owner_update
  on storage.objects
  for update to authenticated
  using (
    bucket_id = 'quick-note-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) >= 2
  )
  with check (
    bucket_id = 'quick-note-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) >= 2
  );

drop policy if exists quick_note_images_owner_delete on storage.objects;
create policy quick_note_images_owner_delete
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'quick-note-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) >= 2
  );

-- ============================================================================
-- 4. UNIFIED CAS SYNC ALLOWLIST (39 TABLES)
--    Preserves all 38 existing tables and cascade/unlinking rules from
--    20261231010000_plans_os_v2_targets_checkins.sql and adds quick_notes.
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
    'finance_profiles','finance_commitments','finance_vaults','finance_wishlist','finance_transactions',
    'quick_notes'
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
    'finance_profiles','finance_commitments','finance_vaults','finance_wishlist','finance_transactions',
    'quick_notes'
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
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'quick_notes'
    ) then
      alter publication supabase_realtime add table public.quick_notes;
    end if;
  end if;
end $$;

notify pgrst, 'reload schema';
