-- Supreme HairKing image manager
-- Run this in Supabase Dashboard > SQL Editor.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
drop policy if exists "Admins can view their own admin access" on public.admin_users;
create policy "Admins can view their own admin access"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_store_admin() from public;
grant execute on function public.is_store_admin() to authenticated;

create table if not exists public.site_media (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  kind text not null check (kind in ('gallery', 'product')),
  product_key text,
  texture text check (texture in ('straight', 'wavy', 'curly')),
  color text check (color in ('black', 'brown', 'blonde')),
  image_path text not null unique,
  is_active boolean not null default true,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  constraint site_media_product_key_check check (
    (kind = 'gallery' and product_key is null and texture is not null and color is not null)
    or (kind = 'product' and product_key is not null and texture is null and color is null)
  )
);

create unique index if not exists site_media_one_active_image_per_product
  on public.site_media (product_key)
  where kind = 'product' and is_active;

alter table public.site_media enable row level security;
drop policy if exists "Anyone can view active site images" on public.site_media;
drop policy if exists "Admins can view all site images" on public.site_media;
create policy "Anyone can view active site images"
  on public.site_media for select to anon, authenticated
  using (is_active);
create policy "Admins can view all site images"
  on public.site_media for select to authenticated
  using ((select public.is_store_admin()));
drop policy if exists "Admins can add site images" on public.site_media;
create policy "Admins can add site images"
  on public.site_media for insert to authenticated
  with check ((select public.is_store_admin()) and created_by = (select auth.uid()));
drop policy if exists "Admins can update site images" on public.site_media;
create policy "Admins can update site images"
  on public.site_media for update to authenticated
  using ((select public.is_store_admin()))
  with check ((select public.is_store_admin()));
drop policy if exists "Admins can delete site images" on public.site_media;
create policy "Admins can delete site images"
  on public.site_media for delete to authenticated
  using ((select public.is_store_admin()));

grant select on public.site_media to anon, authenticated;
grant insert, update, delete on public.site_media to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-images', 'site-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Store admins manage site image objects" on storage.objects;
create policy "Store admins manage site image objects"
  on storage.objects for all to authenticated
  using (bucket_id = 'site-images' and (select public.is_store_admin()))
  with check (bucket_id = 'site-images' and (select public.is_store_admin()));
