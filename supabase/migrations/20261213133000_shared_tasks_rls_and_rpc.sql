-- Support individual shared tasks (SHARE_GRANT.task_id) in RLS & RPCs
-- Allows recipients to view and (if permission='edit') complete tasks shared directly with them.

drop policy if exists shared_individual_life_tasks on public.life_tasks;
create policy shared_individual_life_tasks
  on public.life_tasks
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.share_grants sg
      where sg.task_id = life_tasks.id
        and sg.invited_by_user_id = life_tasks.user_id
        and sg.shared_with_user_id = (select auth.uid())
        and sg.status = 'accepted'
    )
  );

create or replace function public.read_shared_with_me_tasks()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'grantId', sg.id,
        'ownerUserId', sg.invited_by_user_id,
        'ownerDisplayName', coalesce(nullif(btrim(p.user_name), ''), nullif(btrim(sg.partner_display_name), ''), 'عضو مشارك'),
        'permission', sg.permission,
        'task', to_jsonb(t)
      )
      order by sg.invited_at desc
    ),
    '[]'::jsonb
  )
  from public.share_grants sg
  join public.life_tasks t
    on t.id = sg.task_id
   and t.user_id = sg.invited_by_user_id
  left join public.profiles p
    on p.id = sg.invited_by_user_id
  where sg.shared_with_user_id = (select auth.uid())
    and sg.task_id is not null
    and sg.status = 'accepted';
$$;

revoke all on function public.read_shared_with_me_tasks() from public;
grant execute on function public.read_shared_with_me_tasks() to authenticated;

create or replace function public.toggle_shared_task_completion(
  p_owner_id uuid,
  p_task_id text,
  p_is_completed boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  allowed boolean;
  updated_row public.life_tasks%rowtype;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  allowed := (uid = p_owner_id)
    or lifeos_internal.has_home_share_access(p_owner_id, 'home_tasks', 'edit')
    or exists (
      select 1
      from public.share_grants sg
      where sg.task_id = p_task_id
        and sg.invited_by_user_id = p_owner_id
        and sg.shared_with_user_id = uid
        and sg.status = 'accepted'
        and sg.permission = 'edit'
    );

  if not allowed then
    raise exception 'Edit permission required to update this shared task' using errcode = '42501';
  end if;

  update public.life_tasks
     set is_completed = p_is_completed,
         status = case when p_is_completed then 'DONE' else 'TODO' end,
         completed_at = case when p_is_completed then clock_timestamp() else null end,
         completed_by_user_id = case when p_is_completed then uid else null end,
         updated_at = clock_timestamp()
   where id = p_task_id
     and user_id = p_owner_id
   returning * into updated_row;

  if not found then
    raise exception 'Shared task not found' using errcode = 'P0002';
  end if;

  return jsonb_build_object('status', 'updated', 'task', to_jsonb(updated_row));
end $$;

revoke all on function public.toggle_shared_task_completion(uuid, text, boolean) from public;
grant execute on function public.toggle_shared_task_completion(uuid, text, boolean) to authenticated;

notify pgrst, 'reload schema';
