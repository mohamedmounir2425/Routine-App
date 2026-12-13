-- Slice 5B: Live Collaborative Home Sharing (Family & Friends),
--           Atomic Inventory Delta Protection, Safe Shared Mutations, and Supabase Realtime.

-- ============================================================================
-- 1. IDEMPOTENT ATOMIC INVENTORY DELTA LOG & RPC
--    Prevents lost updates when two participants tap +/- at the same time.
-- ============================================================================
create table if not exists public.inventory_delta_ops (
  id text primary key default gen_random_uuid()::text,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  batch_id text not null references public.inventory_items(id) on delete cascade,
  performed_by_user_id uuid not null references auth.users(id) on delete cascade,
  operation_id text not null check (length(btrim(operation_id)) between 1 and 128),
  delta numeric not null check (delta <> 0 and abs(delta) <= 100000000),
  created_at timestamptz not null default now(),
  unique (owner_user_id, operation_id)
);

alter table public.inventory_delta_ops enable row level security;
revoke all on public.inventory_delta_ops from anon, authenticated;

create or replace function public.adjust_inventory_batch_delta(
  p_batch_id text,
  p_delta numeric,
  p_operation_id text,
  p_note text default ''
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  batch public.inventory_items%rowtype;
  existing_op public.inventory_delta_ops%rowtype;
  prev_qty numeric;
  next_qty numeric;
  next_state text;
  entry jsonb;
  now_iso text := to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 100000000 then
    raise exception 'Invalid delta value' using errcode = '22023';
  end if;
  if p_operation_id is null or length(btrim(p_operation_id)) not between 1 and 128 then
    raise exception 'Operation ID required' using errcode = '22023';
  end if;

  select * into batch
    from public.inventory_items
   where id = p_batch_id
   for update;

  if not found then
    raise exception 'Inventory batch not found' using errcode = 'P0002';
  end if;

  if batch.user_id <> uid and not lifeos_internal.has_home_share_access(batch.user_id, 'kitchen_inventory', 'edit') then
    raise exception 'Not authorized to adjust this inventory batch' using errcode = '42501';
  end if;

  -- Idempotency check: if this operation_id was already applied, return current row safely
  select * into existing_op
    from public.inventory_delta_ops
   where owner_user_id = batch.user_id
     and operation_id = p_operation_id;

  if found then
    return jsonb_build_object('status', 'deduplicated', 'row', to_jsonb(batch));
  end if;

  prev_qty := coalesce(batch.quantity, 0);
  next_qty := greatest(0, round((prev_qty + p_delta)::numeric, 6));
  next_state := case
    when next_qty = 0 then 'out'
    when batch.low_threshold is not null and next_qty <= batch.low_threshold then 'low'
    else 'available'
  end;

  entry := jsonb_build_object(
    'id', gen_random_uuid()::text,
    'at', now_iso,
    'kind', case when p_delta > 0 then 'purchase' else 'count' end,
    'before', batch.quantity,
    'after', next_qty,
    'unit', coalesce(batch.unit, ''),
    'delta', p_delta,
    'note', coalesce(p_note, ''),
    'performedByUserId', uid::text
  );

  insert into public.inventory_delta_ops(owner_user_id, batch_id, performed_by_user_id, operation_id, delta)
  values (batch.user_id, batch.id, uid, p_operation_id, p_delta);

  perform set_config('lifeos.operation_id', p_operation_id, true);
  perform set_config('lifeos.request_hash', encode(sha256(convert_to(p_operation_id, 'UTF8')), 'hex'), true);

  update public.inventory_items
     set quantity = next_qty,
         state = next_state,
         last_counted_at = clock_timestamp(),
         updated_at = clock_timestamp(),
         history = coalesce(history, '[]'::jsonb) || jsonb_build_array(entry)
   where id = batch.id
   returning * into batch;

  return jsonb_build_object('status', 'applied', 'row', to_jsonb(batch));
end $$;

revoke all on function public.adjust_inventory_batch_delta(text, numeric, text, text) from public;
grant execute on function public.adjust_inventory_batch_delta(text, numeric, text, text) to authenticated;

-- ============================================================================
-- 2. RESPOND TO INCOMING SHARE INVITATION (Partner Accept / Decline)
-- ============================================================================
create or replace function public.respond_to_share_grant(
  p_grant_id text,
  p_decision text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  grant_row public.share_grants%rowtype;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_decision not in ('accepted', 'declined') then
    raise exception 'Decision must be accepted or declined' using errcode = '22023';
  end if;

  -- Ensure any newly verified email invitations are claimed first
  perform public.claim_pending_share_grants();

  select * into grant_row
    from public.share_grants
   where id = p_grant_id
   for update;

  if not found then
    raise exception 'Share grant not found' using errcode = 'P0002';
  end if;

  if grant_row.shared_with_user_id is distinct from uid then
    raise exception 'Only the invited user can respond to this invitation' using errcode = '42501';
  end if;

  if grant_row.status <> 'pending' then
    return jsonb_build_object('status', 'already_responded', 'row', to_jsonb(grant_row));
  end if;

  update public.share_grants
     set status = p_decision,
         responded_at = clock_timestamp()
   where id = grant_row.id
   returning * into grant_row;

  return jsonb_build_object('status', 'updated', 'row', to_jsonb(grant_row));
end $$;

revoke all on function public.respond_to_share_grant(text, text) from public;
grant execute on function public.respond_to_share_grant(text, text) to authenticated;

-- ============================================================================
-- 3. SAFE PARTICIPANT DISPLAY NAMES (Only for connected share_grants)
-- ============================================================================
create or replace function public.get_share_participant_profiles()
returns table (user_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  with connected as (
    select sg.invited_by_user_id as uid
      from public.share_grants sg
     where sg.shared_with_user_id = (select auth.uid())
       and sg.status in ('pending', 'accepted')
    union
    select sg.shared_with_user_id as uid
      from public.share_grants sg
     where sg.invited_by_user_id = (select auth.uid())
       and sg.shared_with_user_id is not null
       and sg.status in ('pending', 'accepted')
  )
  select p.id as user_id,
         coalesce(nullif(btrim(p.user_name), ''), 'عضو مشارك') as display_name
    from public.profiles p
    join connected c on c.uid = p.id;
$$;

revoke all on function public.get_share_participant_profiles() from public;
grant execute on function public.get_share_participant_profiles() to authenticated;

-- ============================================================================
-- 4. SHARED HOME SNAPSHOT & SAFE COLLABORATIVE MUTATION RPCs
-- ============================================================================
create or replace function public.read_shared_home_snapshot(p_owner_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  can_inv boolean;
  can_shop boolean;
  can_rec boolean;
  can_tasks boolean;
  owner_name text;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  can_inv := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'kitchen_inventory', 'view');
  can_shop := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'shopping', 'view');
  can_rec := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'recipes', 'view');
  can_tasks := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'home_tasks', 'view');

  if not (can_inv or can_shop or can_rec or can_tasks) then
    raise exception 'No active share access for this home space' using errcode = '42501';
  end if;

  select coalesce(nullif(btrim(p.user_name), ''), 'عضو مشارك')
    into owner_name
    from public.profiles p
   where p.id = p_owner_id;

  return jsonb_build_object(
    'ownerUserId', p_owner_id,
    'ownerDisplayName', coalesce(owner_name, 'عضو مشارك'),
    'permissions', jsonb_build_object(
      'kitchen_inventory', case
        when uid = p_owner_id or lifeos_internal.has_home_share_access(p_owner_id, 'kitchen_inventory', 'edit') then 'edit'
        when can_inv then 'view' else 'none' end,
      'shopping', case
        when uid = p_owner_id or lifeos_internal.has_home_share_access(p_owner_id, 'shopping', 'edit') then 'edit'
        when can_shop then 'view' else 'none' end,
      'recipes', case
        when uid = p_owner_id or lifeos_internal.has_home_share_access(p_owner_id, 'recipes', 'edit') then 'edit'
        when can_rec then 'view' else 'none' end,
      'home_tasks', case
        when uid = p_owner_id or lifeos_internal.has_home_share_access(p_owner_id, 'home_tasks', 'edit') then 'edit'
        when can_tasks then 'view' else 'none' end
    ),
    'tables', jsonb_build_object(
      'household_items', case when can_inv then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.household_items r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'inventory_items', case when can_inv then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.inventory_items r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'shopping_items', case when can_shop then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.shopping_items r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'stock_receipts', case when (can_shop or can_inv) then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.stock_receipts r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'recipes', case when can_rec then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.recipes r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'life_tasks', case when can_tasks then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.life_tasks r where r.user_id = p_owner_id and r.space_id = 'home'), '[]'::jsonb) else '[]'::jsonb end
    )
  );
end $$;

revoke all on function public.read_shared_home_snapshot(uuid) from public;
grant execute on function public.read_shared_home_snapshot(uuid) to authenticated;

create or replace function public.apply_shared_home_mutation(
  p_owner_id uuid,
  p_table text,
  p_id text,
  p_action text,
  p_data jsonb default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  section_name text;
  payload jsonb;
  current_row jsonb;
  cols text;
  assignments text;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_action not in ('upsert', 'delete') then
    raise exception 'Invalid action' using errcode = '22023';
  end if;

  section_name := case p_table
    when 'household_items' then 'kitchen_inventory'
    when 'inventory_items' then 'kitchen_inventory'
    when 'shopping_items' then 'shopping'
    when 'stock_receipts' then 'shopping'
    when 'recipes' then 'recipes'
    when 'life_tasks' then 'home_tasks'
    else null
  end;

  if section_name is null then
    raise exception 'Table is not shareable' using errcode = '42501';
  end if;

  if uid <> p_owner_id and not lifeos_internal.has_home_share_access(p_owner_id, section_name, 'edit') then
    raise exception 'Edit permission required for this shared section' using errcode = '42501';
  end if;

  -- Safety guard: prevent non-owners from permanently deleting inventory or catalog records
  if p_action = 'delete' and uid <> p_owner_id and p_table in ('household_items', 'inventory_items') then
    raise exception 'Only the space owner can permanently delete inventory records' using errcode = '42501';
  end if;

  if p_table = 'life_tasks' and p_action = 'upsert' and coalesce(p_data->>'space_id', '') <> 'home' then
    raise exception 'Only home space tasks can be mutated via shared home access' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_owner_id::text, 0));

  execute format('select to_jsonb(r) from public.%I r where id::text = $1 and user_id = $2', p_table)
    into current_row using p_id, p_owner_id;

  if p_action = 'delete' then
    if p_table = 'life_tasks' then
      delete from public.life_tasks where id = p_id and user_id = p_owner_id and space_id = 'home';
    else
      execute format('delete from public.%I where id::text = $1 and user_id = $2', p_table) using p_id, p_owner_id;
    end if;
    return jsonb_build_object('status', 'deleted', 'id', p_id);
  end if;

  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Object payload required' using errcode = '22023';
  end if;

  payload := p_data || jsonb_build_object('id', p_id, 'user_id', p_owner_id::text);

  if p_table = 'shopping_items' and (payload->>'is_bought')::boolean is true and coalesce(payload->>'bought_by_user_id', '') = '' then
    payload := payload || jsonb_build_object('bought_by_user_id', uid::text);
  end if;
  if p_table = 'stock_receipts' and coalesce(payload->>'received_by_user_id', '') = '' then
    payload := payload || jsonb_build_object('received_by_user_id', uid::text);
  end if;
  if p_table = 'life_tasks' and (payload->>'is_completed')::boolean is true and coalesce(payload->>'completed_by_user_id', '') = '' then
    payload := payload || jsonb_build_object('completed_by_user_id', uid::text);
  end if;

  if exists(select 1 from jsonb_object_keys(payload) k where not exists(
    select 1 from pg_attribute a where a.attrelid = format('public.%I', p_table)::regclass
      and a.attname = k and a.attnum > 0 and not a.attisdropped and a.attgenerated = '')) then
    raise exception 'Unknown payload column' using errcode = '22023';
  end if;

  if current_row is null then
    select string_agg(format('%I', k), ',') into cols from jsonb_object_keys(payload) k;
    execute format('insert into public.%I(%s) select %s from jsonb_populate_record(null::public.%I, $1)', p_table, cols, cols, p_table) using payload;
  else
    select string_agg(format('%I=src.%I', k, k), ',') into assignments from jsonb_object_keys(payload) k where k not in ('id', 'user_id');
    execute format('update public.%I dst set %s from jsonb_populate_record(null::public.%I, $1) src where dst.id::text = $2 and dst.user_id = $3', p_table, assignments, p_table) using payload, p_id, p_owner_id;
  end if;

  execute format('select to_jsonb(r) from public.%I r where id::text = $1 and user_id = $2', p_table)
    into current_row using p_id, p_owner_id;

  return jsonb_build_object('status', 'applied', 'row', current_row);
end $$;

revoke all on function public.apply_shared_home_mutation(uuid, text, text, text, jsonb) from public;
grant execute on function public.apply_shared_home_mutation(uuid, text, text, text, jsonb) to authenticated;

-- ============================================================================
-- 5. ENABLE SUPABASE REALTIME FOR COLLABORATIVE HOME TABLES (Free Tier Ready)
-- ============================================================================
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array[
      'household_items',
      'inventory_items',
      'shopping_items',
      'stock_receipts',
      'recipes',
      'life_tasks',
      'share_grants'
    ] loop
      if not exists (
        select 1 from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

notify pgrst, 'reload schema';
