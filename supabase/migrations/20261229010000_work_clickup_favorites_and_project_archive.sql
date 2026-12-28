-- Work ClickUp Favorites, Project Icon & Archive
alter table public.workstreams
  add column if not exists is_favorite boolean not null default false;

alter table public.projects
  add column if not exists icon text check (icon is null or length(icon) <= 32),
  add column if not exists is_favorite boolean not null default false,
  add column if not exists is_archived boolean not null default false;

notify pgrst, 'reload schema';
