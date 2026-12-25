-- Supabase PostgreSQL schema for Construction Materials Catalog
-- Run this SQL in your Supabase project SQL Editor when ready to connect.

create extension if not exists "pgcrypto";

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  alt text not null default 'کاڵای بیناسازی',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists products_sort_order_idx
  on public.products (sort_order asc, created_at desc);

create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

-- Storage bucket (create in Supabase Dashboard -> Storage):
-- Bucket name: product-images (Public bucket)
-- Allow server service role key to upload and delete files; public can read.

alter table public.products enable row level security;
alter table public.app_settings enable row level security;

-- Public catalog read-only policy (products only)
create policy "Public can view product images"
  on public.products
  for select
  using (true);
