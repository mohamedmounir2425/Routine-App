-- Recipe media Phase 1:
-- 1) Widen public.recipes video_url check to allow YouTube, Facebook, fb.watch, Instagram, and TikTok HTTPS links.
-- 2) Provision public Supabase Storage bucket `recipe-images` (WebP/JPEG/PNG up to 512 KB) with owner-scoped RLS.

alter table public.recipes
  drop constraint if exists recipes_video_url_check;

alter table public.recipes
  add constraint recipes_video_url_check check (
    video_url = ''
    or (
      length(video_url) <= 2048
      and video_url ~ '^https://((www\.|m\.)?youtube\.com|youtu\.be|(www\.|m\.|web\.)?facebook\.com|(www\.)?fb\.watch|(www\.|m\.)?instagram\.com|(www\.|m\.|vm\.|vt\.)?tiktok\.com)(/|$)'
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recipe-images',
  'recipe-images',
  true,
  524288,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "recipe_images_public_read" on storage.objects;
create policy "recipe_images_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'recipe-images');

drop policy if exists "recipe_images_owner_insert" on storage.objects;
create policy "recipe_images_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "recipe_images_owner_update" on storage.objects;
create policy "recipe_images_owner_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "recipe_images_owner_delete" on storage.objects;
create policy "recipe_images_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

notify pgrst, 'reload schema';
