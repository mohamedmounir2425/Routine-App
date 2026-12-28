-- Synthetic owners only. Run on an isolated database or wrap through SQL Editor; all fixtures roll back.
begin;

select
  set_config('lifeos.fin_a', gen_random_uuid()::text, true),
  set_config('lifeos.fin_b', gen_random_uuid()::text, true);

insert into auth.users(id, email, raw_user_meta_data) values
  (current_setting('lifeos.fin_a')::uuid, 'finance-a@lifeos-test.invalid', '{}'),
  (current_setting('lifeos.fin_b')::uuid, 'finance-b@lifeos-test.invalid', '{}');

-- 1. Owner A: CRUD, idempotent retry, custom categories, validation, direct write denial
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', current_setting('lifeos.fin_a'), 'role', 'authenticated')::text, true);

do $$
declare
  r jsonb;
  uid text := current_setting('lifeos.fin_a');
  snap jsonb;
  prof_payload jsonb;
  tx_payload jsonb;
begin
  -- Finance profile with custom_categories & cycle_incomes
  prof_payload := jsonb_build_object(
    'currency', 'ج.م',
    'payday_day', 1,
    'monthly_income', 16000,
    'income_type', 'fixed',
    'hide_balances', false,
    'last_payday_split_cycle', '2026-12',
    'is_demo_mode', false,
    'category_limits', jsonb_build_object('groceries', 3000),
    'custom_categories', jsonb_build_array(jsonb_build_object('id', 'custom_cat_car1', 'labelAr', 'صيانة السيارة', 'iconKey', 'wrench')),
    'cycle_incomes', jsonb_build_object('2026-12', 16000),
    'auto_import_home_shopping', true,
    'auto_import_worship_charity', true
  );
  r := public.sync_apply_mutation('finance_profiles', uid, 'upsert', prof_payload, 0, 'fin-prof-create');
  if r->>'status' <> 'applied' or jsonb_array_length(r->'row'->'custom_categories') <> 1 then
    raise exception 'Finance profile create failed: %', r;
  end if;

  -- Idempotent retry
  r := public.sync_apply_mutation('finance_profiles', uid, 'upsert', prof_payload, 0, 'fin-prof-create');
  if (r->>'revision')::int <> 1 then
    raise exception 'Finance profile retry duplicated mutation: %', r;
  end if;

  -- Commitment
  r := public.sync_apply_mutation(
    'finance_commitments',
    'fcm_gameya_1',
    'upsert',
    jsonb_build_object(
      'title', 'جمعية الشغل',
      'kind', 'gameya',
      'amount', 8000,
      'due_day', 1,
      'is_active', true,
      'paid_cycles', jsonb_build_array('2026-12'),
      'total_months', 10,
      'paid_months_count', 4,
      'my_turn_month', 7,
      'counts_as_savings', true,
      'payout_allocations', jsonb_build_array(jsonb_build_object('id', 'ga1', 'targetType', 'vault', 'targetId', 'fvlt_car', 'label', 'العربية', 'amount', 60000))
    ),
    0,
    'fin-comm-create'
  );
  if r->>'status' <> 'applied' then raise exception 'Finance commitment create failed: %', r; end if;

  -- Vault
  r := public.sync_apply_mutation(
    'finance_vaults',
    'fvlt_car',
    'upsert',
    jsonb_build_object(
      'title', 'صندوق العربية',
      'icon', 'car',
      'current_amount', 35000,
      'target_amount', 200000,
      'monthly_target', 500,
      'is_emergency', false,
      'linked_plan_id', 'plan_car',
      'is_archived', false
    ),
    0,
    'fin-vault-create'
  );
  if r->>'status' <> 'applied' then raise exception 'Finance vault create failed: %', r; end if;

  -- Wishlist
  r := public.sync_apply_mutation(
    'finance_wishlist',
    'fwsh_kb',
    'upsert',
    jsonb_build_object(
      'title', 'كيبورد ميكانيكال',
      'estimated_price', 3000,
      'priority', 'soon',
      'status', 'waiting',
      'tier', 'quick_reward',
      'reward_trigger', 'إنهاء مشروع',
      'reward_unlocked', false,
      'saved_amount', 500
    ),
    0,
    'fin-wish-create'
  );
  if r->>'status' <> 'applied' then raise exception 'Finance wishlist create failed: %', r; end if;

  -- Transaction with custom category & operation_id
  tx_payload := jsonb_build_object(
    'cycle_key', '2026-12',
    'kind', 'expense',
    'amount', 450,
    'title', 'تغيير زيت',
    'category_id', 'custom_cat_car1',
    'date', '2026-12-18',
    'is_impulse', false,
    'source_type', 'manual',
    'operation_id', 'op_fin_1',
    'payment_method', 'instapay'
  );
  r := public.sync_apply_mutation('finance_transactions', 'ftx_1', 'upsert', tx_payload, 0, 'fin-tx-create');
  if r->>'status' <> 'applied' or r->'row'->>'category_id' <> 'custom_cat_car1' then
    raise exception 'Finance tx create failed: %', r;
  end if;

  -- Update + stale conflict
  r := public.sync_apply_mutation('finance_transactions', 'ftx_1', 'upsert', tx_payload || jsonb_build_object('amount', 520), 1, 'fin-tx-update');
  if r->>'status' <> 'applied' or (r->'row'->>'amount')::numeric <> 520 then
    raise exception 'Finance tx update failed: %', r;
  end if;
  r := public.sync_apply_mutation('finance_transactions', 'ftx_1', 'upsert', tx_payload || jsonb_build_object('amount', 999), 1, 'fin-tx-stale');
  if r->>'status' <> 'conflict' then
    raise exception 'Finance stale write should conflict: %', r;
  end if;

  -- Invalid category_id rejected
  begin
    perform public.sync_apply_mutation(
      'finance_transactions',
      'ftx_bad',
      'upsert',
      tx_payload || jsonb_build_object('category_id', 'bad_category', 'operation_id', 'op_fin_bad'),
      0,
      'fin-tx-bad-cat'
    );
    raise exception 'Invalid category_id accepted';
  exception when check_violation then null;
  end;

  -- Direct UPDATE denied (RPC-only writes)
  begin
    update public.finance_transactions set amount = 1 where id = 'ftx_1';
    raise exception 'Direct finance write accepted';
  exception when insufficient_privilege then null;
  end;

  -- Snapshot includes all 5 finance tables
  snap := public.sync_read_snapshot()->'tables';
  if jsonb_array_length(snap->'finance_profiles') <> 1
     or jsonb_array_length(snap->'finance_commitments') <> 1
     or jsonb_array_length(snap->'finance_vaults') <> 1
     or jsonb_array_length(snap->'finance_wishlist') <> 1
     or jsonb_array_length(snap->'finance_transactions') <> 1 then
    raise exception 'Finance snapshot counts mismatch';
  end if;
end $$;

-- 2. Owner B: Complete RLS & snapshot isolation
select set_config('request.jwt.claims', json_build_object('sub', current_setting('lifeos.fin_b'), 'role', 'authenticated')::text, true);

do $$
declare
  snap jsonb;
  r jsonb;
begin
  if exists(select 1 from public.finance_profiles)
     or exists(select 1 from public.finance_commitments)
     or exists(select 1 from public.finance_vaults)
     or exists(select 1 from public.finance_wishlist)
     or exists(select 1 from public.finance_transactions) then
    raise exception 'Finance RLS leak detected';
  end if;

  snap := public.sync_read_snapshot()->'tables';
  if jsonb_array_length(snap->'finance_profiles') <> 0
     or jsonb_array_length(snap->'finance_transactions') <> 0 then
    raise exception 'Finance snapshot leak detected';
  end if;

  begin
    perform public.sync_apply_mutation('finance_profiles', current_setting('lifeos.fin_a'), 'upsert', jsonb_build_object('currency', 'USD'), 0, 'fin-prof-hijack');
    raise exception 'Cross-account finance_profiles write accepted';
  exception when insufficient_privilege then null;
  end;

  r := public.sync_apply_mutation('finance_transactions', 'ftx_1', 'read', null, 0, 'fin-other-read');
  if r->'row' <> 'null'::jsonb then
    raise exception 'Finance cross-account read leak: %', r;
  end if;
end $$;

-- 3. Owner A: Tombstone delete & resurrection conflict
select set_config('request.jwt.claims', json_build_object('sub', current_setting('lifeos.fin_a'), 'role', 'authenticated')::text, true);

do $$
declare r jsonb;
begin
  r := public.sync_apply_mutation('finance_transactions', 'ftx_1', 'delete', null, 2, 'fin-tx-delete');
  if not (r->>'deleted')::boolean then
    raise exception 'Finance tombstone missing: %', r;
  end if;
  r := public.sync_apply_mutation(
    'finance_transactions',
    'ftx_1',
    'upsert',
    jsonb_build_object('cycle_key', '2026-12', 'kind', 'expense', 'amount', 100, 'title', 'X', 'category_id', 'other', 'date', '2026-12-18'),
    2,
    'fin-tx-resurrect'
  );
  if r->>'status' <> 'conflict' then
    raise exception 'Finance tombstone resurrected: %', r;
  end if;
end $$;

-- 4. Anon rejected
set local role anon;
do $$
begin
  begin
    perform 1 from public.finance_profiles;
    raise exception 'Anonymous finance read allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select true as passed, 'Finance: 5 tables, personal RLS, custom categories, CAS retries, tombstones, snapshot isolation' as verified;
rollback;
