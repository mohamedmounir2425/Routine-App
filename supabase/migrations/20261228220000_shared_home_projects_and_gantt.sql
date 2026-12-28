-- Stage 1: Home Sharing for Calendar & Gantt (`home_projects`)
-- Extends share_grants.section_scope with 'home_projects', adds RLS & RPC support
-- for sharing home-space projects and their linked tasks while keeping work-space
-- projects and unrelated tasks strictly isolated, and enables Realtime on projects.

-- ============================================================================
-- 1. EXTEND SHARE_GRANTS SECTION_SCOPE CHECK CONSTRAINT
--    Dynamically drop any existing check constraint referencing section_scope
--    or kitchen_inventory, then recreate with 'home_projects'.
-- ============================================================================
do $$
declare
  con_name text;
begin
  for con_name in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'public.share_grants'::regclass
       and c.contype = 'c'
       and (
         c.conname ilike '%section_scope%'
         or pg_get_constraintdef(c.oid) ilike '%kitchen_inventory%'
       )
  loop
    execute format('alter table public.share_grants drop constraint if exists %I', con_name);
  end loop;
end $$;

alter table public.share_grants
  add constraint share_grants_section_scope_check
  check (section_scope in ('all', 'kitchen_inventory', 'shopping', 'recipes', 'home_tasks', 'home_projects'));

-- ============================================================================
-- 2. RLS POLICIES FOR SHARED HOME PROJECTS & PROJECT-LINKED HOME TASKS
--    Work-space projects (space_id = 'work') remain 100% isolated.
--    Individual task sharing policy (shared_individual_life_tasks) is untouched.
-- ============================================================================
drop policy if exists shared_home_projects on public.projects;
create policy shared_home_projects
  on public.projects
  for select
  to authenticated
  using (
    coalesce(space_id, 'home') = 'home'
    and lifeos_internal.has_home_share_access(user_id, 'home_projects', 'view')
  );

drop policy if exists shared_home_life_tasks on public.life_tasks;
create policy shared_home_life_tasks
  on public.life_tasks
  for select
  to authenticated
  using (
    space_id = 'home'
    and (
      lifeos_internal.has_home_share_access(user_id, 'home_tasks', 'view')
      or (
        project_id is not null
        and lifeos_internal.has_home_share_access(user_id, 'home_projects', 'view')
      )
    )
  );

-- ============================================================================
-- 3. UPDATE READ_SHARED_HOME_SNAPSHOT RPC
--    Includes 'home_projects' permission, 'projects' table (home only), and
--    project-linked home life_tasks when caller has home_projects access.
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
  can_projects boolean;
  owner_name text;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  can_inv := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'kitchen_inventory', 'view');
  can_shop := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'shopping', 'view');
  can_rec := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'recipes', 'view');
  can_tasks := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'home_tasks', 'view');
  can_projects := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'home_projects', 'view');

  if not (can_inv or can_shop or can_rec or can_tasks or can_projects) then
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
        when can_tasks then 'view' else 'none' end,
      'home_projects', case
        when uid = p_owner_id or lifeos_internal.has_home_share_access(p_owner_id, 'home_projects', 'edit') then 'edit'
        when can_projects then 'view' else 'none' end
    ),
    'tables', jsonb_build_object(
      'household_items', case when can_inv then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.household_items r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'inventory_items', case when can_inv then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.inventory_items r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'shopping_items', case when can_shop then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.shopping_items r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'stock_receipts', case when (can_shop or can_inv) then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.stock_receipts r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'recipes', case when can_rec then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.recipes r where r.user_id = p_owner_id), '[]'::jsonb) else '[]'::jsonb end,
      'projects', case when can_projects then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.projects r where r.user_id = p_owner_id and coalesce(r.space_id, 'home') = 'home'), '[]'::jsonb) else '[]'::jsonb end,
      'life_tasks', case
        when can_tasks then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.life_tasks r where r.user_id = p_owner_id and r.space_id = 'home'), '[]'::jsonb)
        when can_projects then coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.life_tasks r where r.user_id = p_owner_id and r.space_id = 'home' and r.project_id is not null), '[]'::jsonb)
        else '[]'::jsonb end
    )
  );
end $$;

revoke all on function public.read_shared_home_snapshot(uuid) from public;
grant execute on function public.read_shared_home_snapshot(uuid) to authenticated;

-- ============================================================================
-- 4. UPDATE APPLY_SHARED_HOME_MUTATION RPC
--    Preserves all existing safety guards and actor stamping, and adds
--    home-only project mutations + project-scoped task mutations.
-- ============================================================================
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
  has_task_edit boolean := false;
  has_project_edit boolean := false;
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
    when 'projects' then 'home_projects'
    else null
  end;

  if section_name is null then
    raise exception 'Table is not shareable' using errcode = '42501';
  end if;

  if p_table = 'life_tasks' then
    has_task_edit := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'home_tasks', 'edit');
    has_project_edit := (uid = p_owner_id) or lifeos_internal.has_home_share_access(p_owner_id, 'home_projects', 'edit');
    if not (has_task_edit or has_project_edit) then
      raise exception 'Edit permission required for this shared section' using errcode = '42501';
    end if;
  else
    if uid <> p_owner_id and not lifeos_internal.has_home_share_access(p_owner_id, section_name, 'edit') then
      raise exception 'Edit permission required for this shared section' using errcode = '42501';
    end if;
  end if;

  -- Safety guard: prevent non-owners from permanently deleting inventory or catalog records
  if p_action = 'delete' and uid <> p_owner_id and p_table in ('household_items', 'inventory_items') then
    raise exception 'Only the space owner can permanently delete inventory records' using errcode = '42501';
  end if;

  -- Strict space isolation guards on incoming upsert payload
  if p_table = 'life_tasks' and p_action = 'upsert' then
    if p_data is null or jsonb_typeof(p_data) <> 'object' then
      raise exception 'Object payload required' using errcode = '22023';
    end if;
    if coalesce(p_data->>'space_id', '') <> 'home' then
      raise exception 'Only home space tasks can be mutated via shared home access' using errcode = '42501';
    end if;
    if not has_task_edit then
      if coalesce(p_data->>'project_id', '') = '' then
        raise exception 'Project-scoped edit permission requires a project_id on life_tasks' using errcode = '42501';
      end if;
      if not exists (
        select 1
          from public.projects p
         where p.id = p_data->>'project_id'
           and p.user_id = p_owner_id
           and coalesce(p.space_id, 'home') = 'home'
      ) then
        raise exception 'Referenced project is not a shared home project' using errcode = '42501';
      end if;
    end if;
  end if;

  if p_table = 'projects' and p_action = 'upsert' then
    if p_data is null or jsonb_typeof(p_data) <> 'object' then
      raise exception 'Object payload required' using errcode = '22023';
    end if;
    if coalesce(p_data->>'space_id', 'home') <> 'home' then
      raise exception 'Only home space projects can be mutated via shared home access' using errcode = '42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_owner_id::text, 0));

  execute format('select to_jsonb(r) from public.%I r where id::text = $1 and user_id = $2', p_table)
    into current_row using p_id, p_owner_id;

  -- Strict space & scope isolation guards against existing rows (prevents overwriting/deleting work rows)
  if p_table = 'projects' and current_row is not null and coalesce(current_row->>'space_id', 'home') <> 'home' then
    raise exception 'Only home space projects can be mutated via shared home access' using errcode = '42501';
  end if;

  if p_table = 'life_tasks' and current_row is not null then
    if coalesce(current_row->>'space_id', '') <> 'home' then
      raise exception 'Only home space tasks can be mutated via shared home access' using errcode = '42501';
    end if;
    if not has_task_edit and coalesce(current_row->>'project_id', '') = '' then
      raise exception 'Edit permission required for non-project home tasks' using errcode = '42501';
    end if;
  end if;

  if p_action = 'delete' then
    if p_table = 'projects' then
      delete from public.life_tasks
       where user_id = p_owner_id
         and space_id = 'home'
         and project_id = p_id;
      delete from public.projects
       where id = p_id
         and user_id = p_owner_id
         and coalesce(space_id, 'home') = 'home';
    elsif p_table = 'life_tasks' then
      if has_task_edit then
        delete from public.life_tasks
         where id = p_id
           and user_id = p_owner_id
           and space_id = 'home';
      else
        delete from public.life_tasks
         where id = p_id
           and user_id = p_owner_id
           and space_id = 'home'
           and project_id is not null;
      end if;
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
-- 5. ENABLE SUPABASE REALTIME FOR PUBLIC.PROJECTS (Idempotent)
-- ============================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'projects'
    ) then
      alter publication supabase_realtime add table public.projects;
    end if;
  end if;
end $$;

notify pgrst, 'reload schema';
