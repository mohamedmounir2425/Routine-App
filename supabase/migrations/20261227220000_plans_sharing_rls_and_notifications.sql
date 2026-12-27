-- Phase 3 (Plans Sharing): Per-plan share_grants RLS, uniqueness, and isolated notifications
-- Keeps personal spaces and non-shared plans strictly private.

-- ============================================================================
-- 1. PARTIAL UNIQUE & LOOKUP INDEXES FOR GOAL PLAN SHARING
-- ============================================================================
create unique index if not exists share_grants_goal_plan_user_active_uk
  on public.share_grants (invited_by_user_id, goal_plan_id, shared_with_user_id)
  where goal_plan_id is not null and shared_with_user_id is not null and status in ('pending', 'accepted');

create unique index if not exists share_grants_goal_plan_email_active_uk
  on public.share_grants (invited_by_user_id, goal_plan_id, lower(invited_email))
  where goal_plan_id is not null and invited_email is not null and status in ('pending', 'accepted');

create index if not exists share_grants_goal_plan_lookup_idx
  on public.share_grants (goal_plan_id, shared_with_user_id, status)
  where goal_plan_id is not null;

create index if not exists life_tasks_user_plan_idx
  on public.life_tasks (user_id, plan_id)
  where plan_id is not null;

-- ============================================================================
-- 2. RLS HELPER: lifeos_internal.has_plan_share_access
-- ============================================================================
create or replace function lifeos_internal.has_plan_share_access(
  p_owner_id uuid,
  p_plan_id text,
  p_required_permission text default 'view'
) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_plan_id is not null
    and exists (
      select 1
      from public.share_grants sg
      where sg.invited_by_user_id = p_owner_id
        and sg.shared_with_user_id = (select auth.uid())
        and sg.goal_plan_id = p_plan_id
        and sg.status = 'accepted'
        and (p_required_permission = 'view' or sg.permission = 'edit')
    );
$$;

revoke all on function lifeos_internal.has_plan_share_access(uuid, text, text) from public;
grant execute on function lifeos_internal.has_plan_share_access(uuid, text, text) to authenticated;

-- ============================================================================
-- 3. RLS POLICIES: plans, plan_milestones, and plan-linked life_tasks
-- ============================================================================
drop policy if exists shared_goal_plans_select on public.plans;
create policy shared_goal_plans_select
  on public.plans
  for select
  to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, id, 'view'));

drop policy if exists shared_goal_plans_update on public.plans;
create policy shared_goal_plans_update
  on public.plans
  for update
  to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, id, 'edit'))
  with check (lifeos_internal.has_plan_share_access(user_id, id, 'edit'));

drop policy if exists shared_plan_milestones_select on public.plan_milestones;
create policy shared_plan_milestones_select
  on public.plan_milestones
  for select
  to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'view'));

drop policy if exists shared_plan_milestones_insert on public.plan_milestones;
create policy shared_plan_milestones_insert
  on public.plan_milestones
  for insert
  to authenticated
  with check (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

drop policy if exists shared_plan_milestones_update on public.plan_milestones;
create policy shared_plan_milestones_update
  on public.plan_milestones
  for update
  to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'))
  with check (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

drop policy if exists shared_plan_milestones_delete on public.plan_milestones;
create policy shared_plan_milestones_delete
  on public.plan_milestones
  for delete
  to authenticated
  using (lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit'));

-- Strictly scoped to tasks explicitly linked to a shared goal plan (plan_id is not null)
drop policy if exists shared_plan_life_tasks_select on public.life_tasks;
create policy shared_plan_life_tasks_select
  on public.life_tasks
  for select
  to authenticated
  using (
    plan_id is not null
    and lifeos_internal.has_plan_share_access(user_id, plan_id, 'view')
  );

drop policy if exists shared_plan_life_tasks_insert on public.life_tasks;
create policy shared_plan_life_tasks_insert
  on public.life_tasks
  for insert
  to authenticated
  with check (
    plan_id is not null
    and lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit')
  );

drop policy if exists shared_plan_life_tasks_update on public.life_tasks;
create policy shared_plan_life_tasks_update
  on public.life_tasks
  for update
  to authenticated
  using (
    plan_id is not null
    and lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit')
  )
  with check (
    plan_id is not null
    and lifeos_internal.has_plan_share_access(user_id, plan_id, 'edit')
  );

-- ============================================================================
-- 4. ISOLATE emit_collab_notification PER goal_plan_id
-- ============================================================================
create or replace function public.emit_collab_notification(
  p_room_owner_id uuid,
  p_event_kind text,
  p_tier text,
  p_title text,
  p_detail text,
  p_entity_type text default null,
  p_entity_id text default null,
  p_group_key text default null,
  p_payload jsonb default '{}'::jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_goal_plan_id text := nullif(btrim(coalesce(p_payload->>'goalPlanId', '')), '');
  is_member boolean;
  retention interval;
  recipient record;
  inserted_count integer := 0;
  existing_id uuid;
  coalesce_items jsonb;
  next_count integer;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_tier not in ('urgent', 'milestone', 'ambient') then
    raise exception 'Invalid notification tier' using errcode = '22023';
  end if;

  if v_goal_plan_id is not null then
    is_member := (uid = p_room_owner_id)
      or exists (
        select 1
        from public.share_grants sg
        where sg.invited_by_user_id = p_room_owner_id
          and sg.shared_with_user_id = uid
          and sg.goal_plan_id = v_goal_plan_id
          and sg.status = 'accepted'
      );
  else
    is_member := (uid = p_room_owner_id)
      or exists (
        select 1
        from public.share_grants sg
        where sg.invited_by_user_id = p_room_owner_id
          and sg.shared_with_user_id = uid
          and sg.goal_plan_id is null
          and sg.status = 'accepted'
      );
  end if;

  if not is_member then
    return 0;
  end if;

  retention := case p_tier
    when 'urgent' then interval '30 days'
    when 'milestone' then interval '14 days'
    else interval '24 hours'
  end;

  for recipient in
    select distinct target_uid from (
      select p_room_owner_id as target_uid
      union
      select sg.shared_with_user_id as target_uid
      from public.share_grants sg
      where sg.invited_by_user_id = p_room_owner_id
        and sg.shared_with_user_id is not null
        and sg.status in ('accepted', 'pending')
        and (
          (v_goal_plan_id is not null and sg.goal_plan_id = v_goal_plan_id)
          or (v_goal_plan_id is null and sg.goal_plan_id is null)
        )
    ) t
    where t.target_uid is not null
      and t.target_uid <> uid
  loop
    existing_id := null;

    if p_group_key is not null and btrim(p_group_key) <> '' then
      select cn.id, coalesce(cn.payload->'groupedItems', '[]'::jsonb), coalesce((cn.payload->>'groupedCount')::integer, 1)
        into existing_id, coalesce_items, next_count
      from public.collab_notifications cn
      where cn.recipient_user_id = recipient.target_uid
        and cn.group_key = p_group_key
        and cn.created_at >= clock_timestamp() - interval '5 minutes'
      order by cn.created_at desc
      limit 1;
    end if;

    if existing_id is not null then
      if p_payload ? 'itemName' and length(btrim(coalesce(p_payload->>'itemName', ''))) > 0 then
        if not (coalesce_items ? (p_payload->>'itemName')) then
          coalesce_items := coalesce_items || jsonb_build_array(p_payload->>'itemName');
        end if;
      end if;

      update public.collab_notifications
         set detail = p_detail,
             title = p_title,
             payload = coalesce(p_payload, '{}'::jsonb) || jsonb_build_object(
               'groupedItems', coalesce_items,
               'groupedCount', next_count + 1
             ),
             is_read = false,
             created_at = clock_timestamp(),
             expires_at = clock_timestamp() + retention
       where id = existing_id;
    else
      coalesce_items := case
        when p_payload ? 'itemName' and length(btrim(coalesce(p_payload->>'itemName', ''))) > 0
          then jsonb_build_array(p_payload->>'itemName')
        else '[]'::jsonb
      end;

      insert into public.collab_notifications (
        recipient_user_id,
        actor_user_id,
        room_owner_id,
        event_kind,
        tier,
        entity_type,
        entity_id,
        group_key,
        title,
        detail,
        payload,
        is_read,
        is_pinned,
        expires_at
      ) values (
        recipient.target_uid,
        uid,
        p_room_owner_id,
        p_event_kind,
        p_tier,
        p_entity_type,
        p_entity_id,
        nullif(btrim(coalesce(p_group_key, '')), ''),
        p_title,
        p_detail,
        coalesce(p_payload, '{}'::jsonb) || jsonb_build_object(
          'groupedItems', coalesce_items,
          'groupedCount', 1
        ),
        false,
        false,
        clock_timestamp() + retention
      );
    end if;

    inserted_count := inserted_count + 1;
  end loop;

  return inserted_count;
end $$;

revoke all on function public.emit_collab_notification(uuid, text, text, text, text, text, text, text, jsonb) from public;
grant execute on function public.emit_collab_notification(uuid, text, text, text, text, text, text, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
