-- Discount prices, promo codes, cart-offer settings, and payment receipts.

alter table public.products
  add column if not exists discount_price numeric(12,2);

alter table public.orders
  add column if not exists promo_code text;

alter table public.orders
  add column if not exists promo_discount numeric(12,2) not null default 0;

alter table public.orders
  add column if not exists receipt_image_url text;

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

drop policy if exists "promo_read" on public.promo_codes;
create policy "promo_read" on public.promo_codes
  for select using (is_active = true or public.is_admin());

drop policy if exists "promo_admin_write" on public.promo_codes;
create policy "promo_admin_write" on public.promo_codes
  for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "settings_read" on public.site_settings;
create policy "settings_read" on public.site_settings
  for select using (true);

drop policy if exists "settings_admin_write" on public.site_settings;
create policy "settings_admin_write" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

insert into public.site_settings (key, value)
values (
  'cart_offer',
  '{"is_active": false, "threshold_amount": 2000, "offer_title_bn": "ফ্রি ডেলিভারি", "offer_title_en": "Free Delivery"}'::jsonb
)
on conflict (key) do nothing;

insert into storage.buckets (id, name, public)
values ('payment-receipts', 'payment-receipts', true)
on conflict (id) do update set public = true;

drop policy if exists "receipts_insert" on storage.objects;
create policy "receipts_insert" on storage.objects
  for insert to public
  with check (bucket_id = 'payment-receipts');

drop policy if exists "receipts_read" on storage.objects;
create policy "receipts_read" on storage.objects
  for select to public
  using (bucket_id = 'payment-receipts');
