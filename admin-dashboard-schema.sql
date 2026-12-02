-- Additive schema for the Supreme HairKing operations dashboard.
-- Run after supabase-schema.sql in Supabase SQL Editor.

create or replace function public.is_store_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admin_users where user_id = (select auth.uid())); $$;
revoke all on function public.is_store_admin() from public;
grant execute on function public.is_store_admin() to authenticated;

create table if not exists public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now()
);
alter table public.customer_profiles enable row level security;
drop policy if exists "Customers view own profile" on public.customer_profiles;
create policy "Customers view own profile" on public.customer_profiles for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Customers update own profile" on public.customer_profiles;
create policy "Customers update own profile" on public.customer_profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Admins view customer directory" on public.customer_profiles;
create policy "Admins view customer directory" on public.customer_profiles for select to authenticated using ((select public.is_store_admin()));
grant select on public.customer_profiles to authenticated;
grant update (full_name, phone) on public.customer_profiles to authenticated;

create or replace function public.sync_customer_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.customer_profiles (user_id, email, full_name, phone, created_at)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data->>'full_name', ''), coalesce(new.raw_user_meta_data->>'phone', ''), new.created_at)
  on conflict (user_id) do update set email = excluded.email, full_name = excluded.full_name, phone = excluded.phone;
  return new;
end;
$$;
drop trigger if exists on_auth_user_profile_created on auth.users;
create trigger on_auth_user_profile_created after insert or update of email, raw_user_meta_data on auth.users for each row execute function public.sync_customer_profile();
insert into public.customer_profiles (user_id, email, full_name, phone, created_at)
select id, coalesce(email, ''), coalesce(raw_user_meta_data->>'full_name', ''), coalesce(raw_user_meta_data->>'phone', ''), created_at from auth.users
on conflict (user_id) do update set email = excluded.email, full_name = excluded.full_name, phone = excluded.phone;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique,
  description text not null default '',
  hair_type text not null default 'straight' check (hair_type in ('straight', 'wave', 'deep', 'curly', 'coloured')),
  price_ngn bigint not null check (price_ngn >= 0),
  image_path text not null default '',
  variant_options jsonb not null default '{"lengths":[],"textures":[],"laceTypes":[],"densities":[]}'::jsonb,
  stock_status text not null default 'in_stock' check (stock_status in ('in_stock', 'low_stock', 'sold_out')),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  is_best_seller boolean not null default false,
  is_new_arrival boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_active_created_idx on public.products (is_active, created_at desc);
alter table public.products enable row level security;
drop policy if exists "Visitors view active products" on public.products;
drop policy if exists "Admins view all products" on public.products;
create policy "Visitors view active products" on public.products for select to anon, authenticated using (is_active);
create policy "Admins view all products" on public.products for select to authenticated using ((select public.is_store_admin()));
drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products for all to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  phone text not null default '',
  whatsapp text not null default '',
  delivery_address text not null,
  total_ngn bigint not null check (total_ngn >= 0),
  payment_status text not null default 'pending' check (payment_status in ('paid', 'pending', 'failed')),
  fulfillment_status text not null default 'processing' check (fulfillment_status in ('processing', 'dispatched', 'delivered')),
  created_at timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_payment_status_idx on public.orders (payment_status);
alter table public.orders enable row level security;
drop policy if exists "Admins view orders" on public.orders;
create policy "Admins view orders" on public.orders for select to authenticated using ((select public.is_store_admin()));
drop policy if exists "Admins update order fulfillment" on public.orders;
create policy "Admins update order fulfillment" on public.orders for update to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
grant select on public.orders to authenticated;
grant update (fulfillment_status) on public.orders to authenticated;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  variant_label text not null default '',
  quantity integer not null check (quantity > 0),
  unit_price_ngn bigint not null check (unit_price_ngn >= 0)
);
alter table public.order_items enable row level security;
drop policy if exists "Admins view order items" on public.order_items;
create policy "Admins view order items" on public.order_items for select to authenticated using ((select public.is_store_admin()));
grant select on public.order_items to authenticated;

create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and char_length(code) between 3 and 32),
  discount_percent smallint not null check (discount_percent between 1 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.promo_codes enable row level security;
drop policy if exists "Admins manage promo codes" on public.promo_codes;
create policy "Admins manage promo codes" on public.promo_codes for all to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
grant select, insert, update, delete on public.promo_codes to authenticated;

create table if not exists public.store_settings (
  id boolean primary key default true check (id),
  announcement_text text not null default '',
  hero_image_path text not null default '',
  promo_image_path text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (true) on conflict (id) do nothing;
alter table public.store_settings enable row level security;
drop policy if exists "Visitors view store settings" on public.store_settings;
create policy "Visitors view store settings" on public.store_settings for select to anon, authenticated using (true);
drop policy if exists "Admins update store settings" on public.store_settings;
create policy "Admins update store settings" on public.store_settings for update to authenticated using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
grant select on public.store_settings to anon, authenticated;
grant update on public.store_settings to authenticated;
