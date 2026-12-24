-- Smart 3-tier collaborative notifications with offline persistence and coalescing
-- Tiers: urgent (30d), milestone (14d), ambient (24h)

create table if not exists public.collab_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  room_owner_id uuid not null references auth.users(id) on delete cascade,
  event_kind varchar(64) not null,
  tier varchar(16) not null check (tier in ('urgent', 'milestone', 'ambient')),
  entity_type varchar(32),
  entity_id text,
  group_key varchar(180),
  title varchar(200) not null,
  detail text not null,
  payload jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_collab_notif_recipient_created
  on public.collab_notifications (recipient_user_id, created_at desc);

create index if not exists idx_collab_notif_recipient_unread
  on public.collab_notifications (recipient_user_id, is_read)
  where is_read = false;

create index if not exists idx_collab_notif_coalesce
  on public.collab_notifications (recipient_user_id, group_key, created_at desc)
  where group_key is not null;

alter table public.collab_notifications enable row level security;

drop policy if exists collab_notifications_select_own on public.collab_notifications;
create policy collab_notifications_select_own
  on public.collab_notifications for select to authenticated
  using (recipient_user_id = (select auth.uid()));

drop policy if exists collab_notifications_update_own on public.collab_notifications;
create policy collab_notifications_update_own
  on public.collab_notifications for update to authenticated
  using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));

drop policy if exists collab_notifications_delete_own on public.collab_notifications;
create policy collab_notifications_delete_own
  on public.collab_notifications for delete to authenticated
  using (recipient_user_id = (select auth.uid()));

revoke insert on public.collab_notifications from anon, authenticated;

-- Emit notification to all accepted connected participants in a shared home room (excluding actor)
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
  uid uuid := auth.uid();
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

  is_member := (uid = p_room_owner_id)
    or exists (
      select 1
      from public.share_grants sg
      where sg.invited_by_user_id = p_room_owner_id
        and sg.shared_with_user_id = uid
        and sg.status = 'accepted'
    );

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

-- Fetch latest non-expired notifications for current user (auto-pruning expired non-pinned rows)
create or replace function public.read_collab_notifications(p_limit integer default 60)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  safe_limit integer := greatest(1, least(coalesce(p_limit, 60), 150));
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  delete from public.collab_notifications
   where recipient_user_id = uid
     and is_pinned = false
     and expires_at < clock_timestamp();

  return coalesce(
    (
      select jsonb_agg(row_obj order by created_at desc)
      from (
        select
          cn.created_at,
          jsonb_build_object(
            'id', cn.id::text,
            'actorUserId', coalesce(cn.actor_user_id::text, ''),
            'actorName', coalesce(nullif(btrim(p.user_name), ''), nullif(btrim(cn.payload->>'actorName'), ''), 'عضو'),
            'roomOwnerId', cn.room_owner_id::text,
            'roomOwnerName', coalesce(nullif(btrim(op.user_name), ''), nullif(btrim(cn.payload->>'roomOwnerName'), ''), null),
            'kind', cn.event_kind,
            'tier', cn.tier,
            'entityType', cn.entity_type,
            'entityId', cn.entity_id,
            'targetRoute', cn.payload->>'targetRoute',
            'priority', cn.payload->>'priority',
            'isOutOfStock', coalesce((cn.payload->>'isOutOfStock')::boolean, false),
            'itemName', cn.payload->>'itemName',
            'grantId', cn.payload->>'grantId',
            'groupedItems', coalesce(cn.payload->'groupedItems', '[]'::jsonb),
            'groupedCount', coalesce((cn.payload->>'groupedCount')::integer, 1),
            'title', cn.title,
            'detail', cn.detail,
            'at', to_char(cn.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'read', cn.is_read,
            'pinned', cn.is_pinned
          ) as row_obj
        from public.collab_notifications cn
        left join public.profiles p on p.id = cn.actor_user_id
        left join public.profiles op on op.id = cn.room_owner_id
        where cn.recipient_user_id = uid
        order by cn.created_at desc
        limit safe_limit
      ) sub
    ),
    '[]'::jsonb
  );
end $$;

revoke all on function public.read_collab_notifications(integer) from public;
grant execute on function public.read_collab_notifications(integer) to authenticated;

-- Mark specific notification IDs (or all unread if null) as read
create or replace function public.mark_collab_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  updated_count integer := 0;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_ids is null or cardinality(p_ids) = 0 then
    update public.collab_notifications
       set is_read = true
     where recipient_user_id = uid
       and is_read = false;
  else
    update public.collab_notifications
       set is_read = true
     where recipient_user_id = uid
       and id = any(p_ids)
       and is_read = false;
  end if;

  get diagnostics updated_count = row_count;
  return updated_count;
end $$;

revoke all on function public.mark_collab_notifications_read(uuid[]) from public;
grant execute on function public.mark_collab_notifications_read(uuid[]) to authenticated;

-- Enable Supabase Realtime for collab_notifications safely
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'collab_notifications'
    ) then
      execute 'alter publication supabase_realtime add table public.collab_notifications';
    end if;
  end if;
end $$;

notify pgrst, 'reload schema';
