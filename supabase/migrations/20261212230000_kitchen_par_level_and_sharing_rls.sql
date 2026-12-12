-- Slice 5: Group 3 (Kitchen Catalog / Par Level / 70%+ Match) + Group 7 (Spousal Sharing & Real RLS)
-- Adds: household_items, share_grants, Privacy Guard, verified-email invitation claiming,
--       actor tracking columns, and real partner RLS policies for the Home space.

-- ============================================================================
-- 1. HOUSEHOLD_ITEM (General catalog separated from INVENTORY_BATCH in 3NF)
-- ============================================================================
create table if not exists public.household_items (
  id text primary key check (length(id) between 1 and 512),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  normalized_name text not null check (length(btrim(normalized_name)) between 1 and 160),
  category text not null default '' check (length(category) <= 120),
  default_unit text not null default '' check (length(default_unit) <= 120),
  low_threshold numeric check (low_threshold is null or (low_threshold >= 0 and low_threshold <= 100000000)),
  target_quantity numeric check (target_quantity is null or (target_quantity >= 0 and target_quantity <= 100000000)),
  estimated_unit_price numeric check (estimated_unit_price is null or (estimated_unit_price >= 0 and estimated_unit_price <= 100000000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists household_items_owner_lower_name_uk
  on public.household_items (user_id, lower(btrim(name)));

create unique index if not exists household_items_owner_normalized_uk
  on public.household_items (user_id, normalized_name);

-- Extend existing Home tables with Group 3 & Group 7 columns
alter table public.inventory_items
  add column if not exists household_item_id text references public.household_items(id) on delete set null,
  add column if not exists brand text not null default '' check (length(brand) <= 120);

create index if not exists inventory_items_owner_household_item_idx
  on public.inventory_items (user_id, household_item_id);

alter table public.shopping_items
  add column if not exists household_item_id text references public.household_items(id) on delete set null,
  add column if not exists source_recipe_id text references public.recipes(id) on delete set null,
  add column if not exists bought_by_user_id uuid references auth.users(id) on delete set null;

alter table public.stock_receipts
  add column if not exists total_cost numeric check (total_cost is null or (total_cost >= 0 and total_cost <= 100000000)),
  add column if not exists received_by_user_id uuid references auth.users(id) on delete set null;

alter table public.life_tasks
  add column if not exists completed_by_user_id uuid references auth.users(id) on delete set null;

-- ============================================================================
-- 2. SHARE_GRANT (Group 7: Spousal Sharing & Permissions + Privacy Guard)
-- ============================================================================
create table if not exists public.share_grants (
  id text primary key check (length(id) between 1 and 512),
  user_id uuid not null references auth.users(id) on delete cascade,
  invited_by_user_id uuid not null references auth.users(id) on delete cascade,
  shared_with_user_id uuid references auth.users(id) on delete cascade,
  invited_email text check (invited_email is null or length(btrim(invited_email)) between 3 and 320),
  user_space_id text,
  task_id text,
  project_id text,
  goal_plan_id text,
  section_scope text not null default 'all' check (
    section_scope in ('all', 'kitchen_inventory', 'shopping', 'recipes', 'home_tasks')
  ),
  permission text not null default 'view' check (permission in ('view', 'edit')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  partner_display_name text check (partner_display_name is null or length(partner_display_name) <= 120),
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  revoked_at timestamptz,
  -- 3NF & security constraints from Group 7
  constraint share_grants_no_self_share check (invited_by_user_id is distinct from shared_with_user_id),
  constraint share_grants_recipient_required check (shared_with_user_id is not null or invited_email is not null),
  constraint share_grants_section_requires_space check (user_space_id is not null or section_scope = 'all'),
  -- Privacy Guard: health, worship, finance, and today are 100% personal and NEVER shareable
  constraint share_grants_privacy_guard check (
    user_space_id is null or lower(btrim(user_space_id)) not in ('health', 'worship', 'finance', 'today')
  )
);

create unique index if not exists share_grants_space_user_scope_active_uk
  on public.share_grants (invited_by_user_id, user_space_id, shared_with_user_id, section_scope)
  where user_space_id is not null and shared_with_user_id is not null and status in ('pending', 'accepted');

create unique index if not exists share_grants_space_email_scope_active_uk
  on public.share_grants (invited_by_user_id, user_space_id, lower(invited_email), section_scope)
  where user_space_id is not null and invited_email is not null and status in ('pending', 'accepted');

create index if not exists share_grants_recipient_status_idx
  on public.share_grants (shared_with_user_id, status);

create index if not exists share_grants_email_status_idx
  on public.share_grants (lower(invited_email), status);

-- ============================================================================
-- 3. REAL RLS HELPER & VERIFIED-EMAIL INVITATION CLAIMING
-- ============================================================================
create or replace function lifeos_internal.has_home_share_access(
  p_owner_id uuid,
  p_section text,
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
      and sg.user_space_id = 'home'
      and sg.status = 'accepted'
      and (sg.section_scope = 'all' or sg.section_scope = p_section)
      and (p_required_permission = 'view' or sg.permission = 'edit')
  );
$$;

-- Security rule (Group 7): Auto-link email invitations ONLY after email verification!
create or replace function public.claim_pending_share_grants()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  verified_email text;
  claimed_count int := 0;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select lower(u.email)
    into verified_email
    from auth.users u
   where u.id = uid
     and u.email_confirmed_at is not null
     and u.email is not null;

  if verified_email is null then
    return 0;
  end if;

  update public.share_grants
     set shared_with_user_id = uid
   where shared_with_user_id is null
     and invited_by_user_id <> uid
     and status = 'pending'
     and lower(btrim(invited_email)) = verified_email;

  get diagnostics claimed_count = row_count;
  return claimed_count;
end $$;

revoke all on function public.claim_pending_share_grants() from public;
grant execute on function public.claim_pending_share_grants() to authenticated;

-- ============================================================================
-- 4. RLS POLICIES & VERSION TRACKING TRIGGERS
-- ============================================================================
alter table public.household_items enable row level security;
revoke all on public.household_items from anon, authenticated;
grant select on public.household_items to authenticated;

drop policy if exists own_or_shared_household_items on public.household_items;
create policy own_or_shared_household_items
  on public.household_items
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or lifeos_internal.has_home_share_access(user_id, 'kitchen_inventory', 'view')
  );

drop trigger if exists lifeos_track_version on public.household_items;
create trigger lifeos_track_version
  after insert or update or delete on public.household_items
  for each row execute function lifeos_internal.track_entity_version();

alter table public.share_grants enable row level security;
revoke all on public.share_grants from anon, authenticated;
grant select on public.share_grants to authenticated;

drop policy if exists own_or_received_share_grants on public.share_grants;
create policy own_or_received_share_grants
  on public.share_grants
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select auth.uid()) = invited_by_user_id
    or (select auth.uid()) = shared_with_user_id
  );

drop trigger if exists lifeos_track_version on public.share_grants;
create trigger lifeos_track_version
  after insert or update or delete on public.share_grants
  for each row execute function lifeos_internal.track_entity_version();

-- Upgrade Home space RLS policies to honor accepted SHARE_GRANTs
drop policy if exists own_inventory_items on public.inventory_items;
drop policy if exists own_or_shared_inventory_items on public.inventory_items;
create policy own_or_shared_inventory_items
  on public.inventory_items
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or lifeos_internal.has_home_share_access(user_id, 'kitchen_inventory', 'view')
  );

drop policy if exists own_shopping_items on public.shopping_items;
drop policy if exists own_or_shared_shopping_items on public.shopping_items;
create policy own_or_shared_shopping_items
  on public.shopping_items
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or lifeos_internal.has_home_share_access(user_id, 'shopping', 'view')
  );

drop policy if exists own_stock_receipts on public.stock_receipts;
drop policy if exists own_or_shared_stock_receipts on public.stock_receipts;
create policy own_or_shared_stock_receipts
  on public.stock_receipts
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or lifeos_internal.has_home_share_access(user_id, 'shopping', 'view')
    or lifeos_internal.has_home_share_access(user_id, 'kitchen_inventory', 'view')
  );

drop policy if exists own_recipes on public.recipes;
drop policy if exists own_or_shared_recipes on public.recipes;
create policy own_or_shared_recipes
  on public.recipes
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or lifeos_internal.has_home_share_access(user_id, 'recipes', 'view')
  );

-- Home tasks only! Health / Worship / Work / Plans remain strictly private unless explicitly shared.
drop policy if exists shared_home_life_tasks on public.life_tasks;
create policy shared_home_life_tasks
  on public.life_tasks
  for select
  to authenticated
  using (
    space_id = 'home'
    and lifeos_internal.has_home_share_access(user_id, 'home_tasks', 'view')
  );

-- ============================================================================
-- 5. UPDATE CAS SYNC MUTATION & SNAPSHOT FUNCTIONS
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
    'quran_hifz_tracker','quran_logs','learning_items','learning_logs'
  ] loop
    if t = 'share_grants' then
      select coalesce(jsonb_agg(to_jsonb(r) order by id), '[]'::jsonb)
        into rows
        from public.share_grants r
       where r.user_id = uid or r.invited_by_user_id = uid or r.shared_with_user_id = uid;
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(r) order by id),''[]''::jsonb) from public.%I r where %I=$1',t,case when t='profiles' then 'id' else 'user_id' end) into rows using uid;
    end if;
    result:=jsonb_set(result,array[t],rows);
  end loop;
  select coalesce(jsonb_agg(to_jsonb(v) order by id),'[]'::jsonb) into versions from public.sync_entity_versions v where user_id=uid;
  return jsonb_build_object('tables',result,'versions',versions);
end $$;

notify pgrst, 'reload schema';
