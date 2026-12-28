-- Batch 3: Finance Space v1 (100% Personal, RLS + CAS Sync Protocol)
-- Tables: finance_profiles, finance_commitments, finance_vaults,
--         finance_wishlist, finance_transactions
-- Note: Cross-entity links (commitment_id, vault_id, linked_plan_id, etc.) are
-- intentionally stored without brittle FK constraints so offline/out-of-order
-- CAS sync and cross-space references remain resilient.

-- ============================================================================
-- 1. FINANCE_PROFILES (1:1 per user)
-- ============================================================================
create table if not exists public.finance_profiles (
  id text primary key check (length(id) between 1 and 128),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  currency text not null default 'ج.م' check (length(btrim(currency)) between 1 and 24),
  payday_day smallint not null default 1 check (payday_day between 1 and 31),
  monthly_income numeric not null default 0 check (monthly_income >= 0),
  income_type text not null default 'fixed' check (income_type in ('fixed', 'variable')),
  hide_balances boolean not null default false,
  last_payday_split_cycle text check (last_payday_split_cycle is null or last_payday_split_cycle ~ '^\d{4}-\d{2}$'),
  is_demo_mode boolean not null default false,
  category_limits jsonb not null default '{}'::jsonb check (jsonb_typeof(category_limits) = 'object'),
  custom_categories jsonb not null default '[]'::jsonb check (jsonb_typeof(custom_categories) = 'array'),
  quick_presets jsonb check (quick_presets is null or jsonb_typeof(quick_presets) = 'array'),
  cycle_incomes jsonb not null default '{}'::jsonb check (jsonb_typeof(cycle_incomes) = 'object'),
  auto_import_home_shopping boolean not null default true,
  auto_import_worship_charity boolean not null default true,
  updated_at timestamptz not null default now(),
  check (id = user_id::text)
);

-- ============================================================================
-- 2. FINANCE_COMMITMENTS (Bills, Gam'eyas, Installments, Allowances, Subs)
-- ============================================================================
create table if not exists public.finance_commitments (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 240),
  kind text not null check (kind in ('bill', 'gameya', 'installment', 'allowance', 'subscription')),
  amount numeric not null default 0 check (amount >= 0),
  due_day smallint not null default 1 check (due_day between 1 and 31),
  is_active boolean not null default true,
  paid_cycles jsonb not null default '[]'::jsonb check (jsonb_typeof(paid_cycles) = 'array'),
  remind_in_today boolean not null default true,
  start_cycle_key text check (start_cycle_key is null or start_cycle_key ~ '^\d{4}-\d{2}$'),
  total_months int check (total_months is null or total_months >= 0),
  paid_months_count int check (paid_months_count is null or paid_months_count >= 0),
  my_turn_month int check (my_turn_month is null or my_turn_month >= 1),
  organizer text check (organizer is null or length(organizer) <= 200),
  counts_as_savings boolean,
  payout_allocations jsonb check (payout_allocations is null or jsonb_typeof(payout_allocations) = 'array'),
  payout_received boolean not null default false,
  payout_cycle_key text check (payout_cycle_key is null or payout_cycle_key ~ '^\d{4}-\d{2}$'),
  total_installments int check (total_installments is null or total_installments >= 0),
  remaining_months int check (remaining_months is null or remaining_months >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists finance_commitments_owner_active_due_idx
  on public.finance_commitments (user_id, is_active, due_day);

-- ============================================================================
-- 3. FINANCE_VAULTS (Savings Goals / Emergency Funds)
-- ============================================================================
create table if not exists public.finance_vaults (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 240),
  icon text not null default 'piggy' check (length(icon) <= 64),
  current_amount numeric not null default 0 check (current_amount >= 0),
  target_amount numeric not null default 0 check (target_amount >= 0),
  monthly_target numeric not null default 0 check (monthly_target >= 0),
  is_emergency boolean not null default false,
  linked_plan_id text check (linked_plan_id is null or length(linked_plan_id) between 1 and 256),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists finance_vaults_owner_archived_idx
  on public.finance_vaults (user_id, is_archived);

create index if not exists finance_vaults_owner_linked_plan_idx
  on public.finance_vaults (user_id, linked_plan_id)
  where linked_plan_id is not null;

-- ============================================================================
-- 4. FINANCE_WISHLIST (Planned Purchases, Cooling-off & Rewards)
-- ============================================================================
create table if not exists public.finance_wishlist (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 240),
  estimated_price numeric not null default 0 check (estimated_price >= 0),
  priority text not null default 'later' check (priority in ('must', 'soon', 'later')),
  status text not null default 'waiting' check (status in ('waiting', 'cooling', 'bought', 'skipped')),
  tier text check (tier is null or tier in ('quick_reward', 'medium_goal', 'big_dream')),
  reward_trigger text,
  reward_unlocked boolean not null default false,
  linked_plan_id text check (linked_plan_id is null or length(linked_plan_id) between 1 and 256),
  linked_milestone_id text check (linked_milestone_id is null or length(linked_milestone_id) between 1 and 256),
  linked_reward_id text check (linked_reward_id is null or length(linked_reward_id) between 1 and 256),
  purchased_transaction_id text check (purchased_transaction_id is null or length(purchased_transaction_id) between 1 and 256),
  cooling_until timestamptz,
  saved_amount numeric check (saved_amount is null or saved_amount >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists finance_wishlist_owner_status_idx
  on public.finance_wishlist (user_id, status);

create index if not exists finance_wishlist_owner_linked_plan_idx
  on public.finance_wishlist (user_id, linked_plan_id)
  where linked_plan_id is not null;

create index if not exists finance_wishlist_owner_linked_milestone_idx
  on public.finance_wishlist (user_id, linked_milestone_id)
  where linked_milestone_id is not null;

create index if not exists finance_wishlist_owner_linked_reward_idx
  on public.finance_wishlist (user_id, linked_reward_id)
  where linked_reward_id is not null;

-- ============================================================================
-- 5. FINANCE_TRANSACTIONS (Expenses, Extra Income, Reconcile, Vault Deposits)
-- ============================================================================
create table if not exists public.finance_transactions (
  id text primary key check (length(id) between 1 and 256),
  user_id uuid not null references auth.users(id) on delete cascade,
  cycle_key text not null check (cycle_key ~ '^\d{4}-\d{2}$'),
  kind text not null check (kind in ('expense', 'income', 'reconcile_adjustment', 'vault_deposit')),
  amount numeric not null default 0 check (amount >= 0),
  title text not null default '' check (length(title) <= 300),
  category_id text not null check (
    category_id in (
      'groceries', 'dining', 'transport', 'entertainment', 'personal',
      'shopping', 'health', 'family', 'charity', 'bills', 'other'
    )
    or category_id ~ '^custom_cat_[a-z0-9_-]{2,48}$'
  ),
  date date not null,
  is_impulse boolean not null default false,
  commitment_id text check (commitment_id is null or length(commitment_id) between 1 and 256),
  vault_id text check (vault_id is null or length(vault_id) between 1 and 256),
  source_type text not null default 'manual' check (
    source_type in (
      'manual', 'home_shopping', 'worship_charity', 'wishlist',
      'gameya_payout', 'reconcile', 'vault_deposit'
    )
  ),
  source_id text check (source_id is null or length(source_id) between 1 and 256),
  operation_id text check (operation_id is null or length(operation_id) between 1 and 256),
  payment_method text check (payment_method is null or payment_method in ('cash', 'bank', 'instapay', 'card')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists finance_transactions_owner_cycle_date_idx
  on public.finance_transactions (user_id, cycle_key, date desc);

create unique index if not exists finance_transactions_owner_operation_uk
  on public.finance_transactions (user_id, operation_id)
  where operation_id is not null;

create index if not exists finance_transactions_owner_source_idx
  on public.finance_transactions (user_id, source_type, source_id)
  where source_id is not null;

-- ============================================================================
-- 6. ENABLE PERSONAL RLS + VERSION TRACKING TRIGGERS (RPC-only writes)
-- ============================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'finance_profiles',
    'finance_commitments',
    'finance_vaults',
    'finance_wishlist',
    'finance_transactions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists own_%I on public.%I', t, t);
    execute format(
      'create policy own_%I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t, t
    );
    execute format('drop trigger if exists lifeos_track_version on public.%I', t);
    execute format(
      'create trigger lifeos_track_version after insert or update or delete on public.%I for each row execute function lifeos_internal.track_entity_version()',
      t
    );
  end loop;
end $$;

-- ============================================================================
-- 7. UPDATE CAS SYNC MUTATION ALLOWLIST (32 TABLES)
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

-- ============================================================================
-- 8. UPDATE READ_SYNC_SNAPSHOT (STRICTLY OWNER-SCOPED, 32 TABLES)
-- ============================================================================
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
    'finance_profiles','finance_commitments','finance_vaults','finance_wishlist','finance_transactions'
  ] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r) order by id),''[]''::jsonb) from public.%I r where %I=$1',t,case when t='profiles' then 'id' else 'user_id' end) into rows using uid;
    result:=jsonb_set(result,array[t],rows);
  end loop;
  select coalesce(jsonb_agg(to_jsonb(v) order by id),'[]'::jsonb) into versions from public.sync_entity_versions v where user_id=uid;
  return jsonb_build_object('tables',result,'versions',versions);
end $$;

notify pgrst, 'reload schema';
