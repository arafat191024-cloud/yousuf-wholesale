-- ===================================================================
-- Yousuf Enterprise — Wholesale Ordering System
-- Phase 1 schema: profiles, categories, products, variants, orders
-- Run this in the Supabase SQL editor on a fresh project.
-- ===================================================================

-- 1. PROFILES ------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  phone text,
  email text,
  address text,
  role text not null default 'customer', -- 'customer' | 'admin'
  created_at timestamptz not null default now()
);

-- Auto-create a profile row whenever a new auth user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, phone, email)
  values (
    new.id,
    new.raw_user_meta_data->>'name',
    new.raw_user_meta_data->>'phone',
    new.email
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. CATEGORIES ------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  created_at timestamptz not null default now()
);

-- 3. PRODUCTS ------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  product_code text,
  description text,
  price numeric(12,2) not null default 0,
  discount_price numeric(12,2),
  stock integer not null default 0,
  min_wholesale_qty integer not null default 1,
  image_url text,
  series text,
  size text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. PRODUCT VARIANTS (e.g. wheel sizes) ----------------------------
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  size text,               -- e.g. '2 inch', '3 inch'
  price numeric(12,2),     -- overrides product price if set
  stock integer not null default 0,
  created_at timestamptz not null default now()
);

-- 5. ADDRESSES -------------------------------------------------------
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text,
  address_line text not null,
  phone text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6. ORDERS ------------------------------------------------------
-- user_id is nullable so guest checkout (phone + shop) can place an order.
-- items is the JSON cart snapshot the admin stock view already reads.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  order_number text unique not null,
  status text not null default 'pending', -- pending|confirmed|processing|shipped|delivered|cancelled
  subtotal numeric(12,2) not null default 0,
  delivery_charge numeric(12,2) not null default 0,
  promo_code text,
  promo_discount numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  delivery_address text,
  shipping_address text,
  delivery_channel text,
  transport_note text,
  phone text,
  customer_name text,
  shop_name text,
  payment_method text, -- cod | bkash | bank
  payment_status text not null default 'pending', -- pending | verified | failed
  transaction_id text,
  sender_number text,
  payment_reference text,
  receipt_image_url text,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists orders_transaction_id_idx on public.orders (transaction_id);
create index if not exists orders_payment_status_idx on public.orders (payment_status);

-- 7. ORDER ITEMS -------------------------------------------------------
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id),
  variant_id uuid references public.product_variants(id),
  quantity integer not null,
  unit_price numeric(12,2) not null,
  subtotal numeric(12,2) not null
);

-- ===================================================================
-- ROW LEVEL SECURITY
-- ===================================================================

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Helper: is the current user an admin?
create or replace function public.is_admin()
returns boolean as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$ language sql stable security definer;

-- PROFILES: user sees/edits own row; admin sees all
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid());

-- CATEGORIES / PRODUCTS / VARIANTS: public read, admin write
create policy "categories_read_all" on public.categories
  for select using (true);
create policy "categories_admin_write" on public.categories
  for all using (public.is_admin()) with check (public.is_admin());

create policy "products_read_all" on public.products
  for select using (true);
create policy "products_admin_write" on public.products
  for all using (public.is_admin()) with check (public.is_admin());

create policy "variants_read_all" on public.product_variants
  for select using (true);
create policy "variants_admin_write" on public.product_variants
  for all using (public.is_admin()) with check (public.is_admin());

-- ADDRESSES: owner only, admin sees all
create policy "addresses_owner" on public.addresses
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid());

-- ORDERS: customer sees own orders; admin sees & updates all
create policy "orders_select_own_or_admin" on public.orders
  for select using (user_id = auth.uid() or public.is_admin());
create policy "orders_insert_own" on public.orders
  for insert with check (user_id = auth.uid());
-- Guest checkout: no session, and the row is not attributed to another user.
create policy "orders_insert_guest" on public.orders
  for insert with check (auth.uid() is null and user_id is null);
create policy "orders_update_admin" on public.orders
  for update using (public.is_admin());
create policy "orders_delete_admin" on public.orders
  for delete using (public.is_admin());
-- Live stock movements: supabase/migrations/20261007_stock_sync.sql

-- PROMOTIONAL BANNERS: public reads live slides; admins manage them
create table if not exists public.promotional_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  image_url text not null,
  target_link text default '/',
  is_active boolean default true,
  priority int default 0,
  created_at timestamptz default now()
);

alter table public.promotional_banners enable row level security;
create policy "banners_read_active_or_admin" on public.promotional_banners
  for select using (is_active = true or public.is_admin());
create policy "banners_admin_write" on public.promotional_banners
  for all using (public.is_admin()) with check (public.is_admin());

-- ORDER ITEMS: visible if you can see the parent order
create policy "order_items_select" on public.order_items
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())
    )
  );
create policy "order_items_insert" on public.order_items
  for insert with check (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = auth.uid()
    )
  );

-- PROMO CODES: shoppers can read active codes; admins manage them
create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('fixed', 'percentage')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  min_order_amount numeric(12,2) not null default 0,
  max_discount numeric(12,2),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.promo_code_upper()
returns trigger as $$
begin
  new.code = upper(trim(new.code));
  return new;
end;
$$ language plpgsql;

drop trigger if exists promo_codes_upper on public.promo_codes;
create trigger promo_codes_upper
  before insert or update on public.promo_codes
  for each row execute procedure public.promo_code_upper();

alter table public.promo_codes enable row level security;
create policy "promo_read" on public.promo_codes
  for select using (is_active = true or public.is_admin());
create policy "promo_admin_write" on public.promo_codes
  for all using (public.is_admin()) with check (public.is_admin());

-- SITE SETTINGS (cart threshold offer)
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;
create policy "settings_read" on public.site_settings
  for select using (true);
create policy "settings_admin_write" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

insert into public.site_settings (key, value)
values (
  'cart_offer',
  '{"is_active": false, "threshold_amount": 2000, "offer_title_bn": "ফ্রি ডেলিভারি", "offer_title_en": "Free Delivery"}'::jsonb
)
on conflict (key) do nothing;

-- HERO BANNERS: homepage offer carousel
create table if not exists public.hero_banners (
  id uuid primary key default gen_random_uuid(),
  title_en text not null,
  title_bn text not null,
  subtitle_en text,
  subtitle_bn text,
  badge_en text,
  badge_bn text,
  image_url text,
  link_url text,
  promo_code text,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.hero_banners enable row level security;
create policy "hero_banners_read" on public.hero_banners
  for select using (is_active = true or public.is_admin());
create policy "hero_banners_admin_write" on public.hero_banners
  for all using (public.is_admin()) with check (public.is_admin());
