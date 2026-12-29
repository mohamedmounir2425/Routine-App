-- Fix: permission denied for table share_grants (42501)
-- Migration 20261212230000 revoked all privileges on public.share_grants and
-- only granted SELECT with a SELECT policy. Direct REST writes from Work Sharing
-- (inviteWorkCollaborator, updateWorkGrantPermission, revokeWorkGrant,
-- respondToWorkShareGrant) require explicit INSERT/UPDATE/DELETE grants + strict RLS.
--
-- LOCAL MIGRATION FILE ONLY — apply via Supabase SQL Editor after reviewing.

grant insert, update, delete on public.share_grants to authenticated;

drop policy if exists own_share_grants_insert on public.share_grants;
create policy own_share_grants_insert
  on public.share_grants
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select auth.uid()) = invited_by_user_id
    and (shared_with_user_id is null or shared_with_user_id <> (select auth.uid()))
  );

drop policy if exists own_share_grants_update on public.share_grants;
create policy own_share_grants_update
  on public.share_grants
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select auth.uid()) = invited_by_user_id
  )
  with check (
    (select auth.uid()) = user_id
    and (select auth.uid()) = invited_by_user_id
  );

drop policy if exists received_share_grants_respond on public.share_grants;
create policy received_share_grants_respond
  on public.share_grants
  for update
  to authenticated
  using ((select auth.uid()) = shared_with_user_id)
  with check ((select auth.uid()) = shared_with_user_id);

drop policy if exists own_share_grants_delete on public.share_grants;
create policy own_share_grants_delete
  on public.share_grants
  for delete
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select auth.uid()) = invited_by_user_id
  );

create or replace function lifeos_internal.guard_share_grant_recipient_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is not null
     and uid = old.shared_with_user_id
     and uid <> old.user_id
     and uid <> old.invited_by_user_id then
    if new.id is distinct from old.id
       or new.user_id is distinct from old.user_id
       or new.invited_by_user_id is distinct from old.invited_by_user_id
       or new.shared_with_user_id is distinct from old.shared_with_user_id
       or new.invited_email is distinct from old.invited_email
       or new.invited_at is distinct from old.invited_at
       or new.revoked_at is distinct from old.revoked_at
       or new.partner_display_name is distinct from old.partner_display_name
       or new.user_space_id is distinct from old.user_space_id
       or new.task_id is distinct from old.task_id
       or new.project_id is distinct from old.project_id
       or new.goal_plan_id is distinct from old.goal_plan_id
       or new.workstream_id is distinct from old.workstream_id
       or new.folder_id is distinct from old.folder_id
       or new.section_scope is distinct from old.section_scope
       or new.permission is distinct from old.permission then
      raise exception 'Recipients can only accept or decline share invitations'
        using errcode = '42501';
    end if;

    if old.status = 'revoked' then
      raise exception 'Revoked share invitations cannot be modified by recipients'
        using errcode = '42501';
    end if;

    if new.status not in ('accepted', 'declined') then
      raise exception 'Recipients can only set status to accepted or declined'
        using errcode = '42501';
    end if;

    if new.status = 'accepted' and old.status <> 'pending' then
      raise exception 'Only pending share invitations can be accepted'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists lifeos_guard_share_grant_recipient_update on public.share_grants;
create trigger lifeos_guard_share_grant_recipient_update
  before update on public.share_grants
  for each row
  execute function lifeos_internal.guard_share_grant_recipient_update();

notify pgrst, 'reload schema';
