-- Homepage hero offer carousel. Public reads active rows; admins manage every row.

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

create index if not exists hero_banners_live_idx
  on public.hero_banners (is_active, display_order asc, created_at asc);

alter table public.hero_banners enable row level security;

drop policy if exists "hero_banners_read" on public.hero_banners;
create policy "hero_banners_read" on public.hero_banners
  for select using (is_active = true or public.is_admin());

drop policy if exists "hero_banners_admin_write" on public.hero_banners;
create policy "hero_banners_admin_write" on public.hero_banners
  for all using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public)
values ('hero-banners', 'hero-banners', true)
on conflict (id) do update set public = true;

drop policy if exists "hero_banners_storage_read" on storage.objects;
create policy "hero_banners_storage_read" on storage.objects
  for select to public
  using (bucket_id = 'hero-banners');

drop policy if exists "hero_banners_storage_insert" on storage.objects;
create policy "hero_banners_storage_insert" on storage.objects
  for insert to public
  with check (bucket_id = 'hero-banners');

drop policy if exists "hero_banners_storage_update" on storage.objects;
create policy "hero_banners_storage_update" on storage.objects
  for update to public
  using (bucket_id = 'hero-banners');

insert into public.hero_banners (
  title_en, title_bn, subtitle_en, subtitle_bn, badge_en, badge_bn,
  image_url, link_url, promo_code, display_order, is_active
)
select
  'Free Delivery On Orders Above ৳5,000',
  '৳৫,০০০+ অর্ডারে ফ্রি ডেলিভারি',
  'Warehouse dispatch across Bangladesh',
  'গুদাম থেকে সারা বাংলাদেশে ডেলিভারি',
  'Limited Time Offer',
  'সীমিত সময়ের অফার',
  banner.image_url,
  nullif(banner.target_link, ''),
  null,
  0,
  true
from (
  select image_url, target_link
  from public.promotional_banners
  where is_active = true and image_url is not null
  order by priority asc, created_at desc
  limit 1
) as banner
where not exists (
  select 1 from public.hero_banners where title_en = 'Free Delivery On Orders Above ৳5,000'
);

insert into public.hero_banners (
  title_en, title_bn, subtitle_en, subtitle_bn, badge_en, badge_bn,
  image_url, link_url, promo_code, display_order, is_active
)
select
  'Free Delivery On Orders Above ৳5,000',
  '৳৫,০০০+ অর্ডারে ফ্রি ডেলিভারি',
  'Warehouse dispatch across Bangladesh',
  'গুদাম থেকে সারা বাংলাদেশে ডেলিভারি',
  'Limited Time Offer',
  'সীমিত সময়ের অফার',
  null,
  null,
  null,
  0,
  true
where not exists (
  select 1 from public.hero_banners where title_en = 'Free Delivery On Orders Above ৳5,000'
);

insert into public.hero_banners (
  title_en, title_bn, subtitle_en, subtitle_bn, badge_en, badge_bn,
  link_url, promo_code, display_order, is_active
)
select
  'Wholesale Caster Wheels in Stock',
  'কাস্টার হুইল পাইকারি স্টকে আছে',
  'Heavy, medium, and light duty sets',
  'হেভি, মিডিয়াম ও লাইট ডিউটি সেট',
  'In Stock',
  'স্টকে আছে',
  '/category/caster-wheels',
  null,
  1,
  true
where not exists (
  select 1 from public.hero_banners where title_en = 'Wholesale Caster Wheels in Stock'
);

insert into public.hero_banners (
  title_en, title_bn, subtitle_en, subtitle_bn, badge_en, badge_bn,
  link_url, promo_code, display_order, is_active
)
select
  'Save ৳200 on your wholesale order',
  'পাইকারি অর্ডারে ৳২০০ ছাড়',
  'Apply the code at checkout',
  'চেকআউটে কোডটি প্রয়োগ করুন',
  'Promo',
  'প্রোমো',
  '/checkout',
  'SAVE200',
  2,
  true
where not exists (
  select 1 from public.hero_banners where title_en = 'Save ৳200 on your wholesale order'
);
