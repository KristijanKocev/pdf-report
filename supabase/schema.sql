-- Run this SQL in Supabase SQL editor.
-- It creates core tables, RLS policies, and private storage for plan PDFs.

create extension if not exists pgcrypto;

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  original_name text not null,
  file_path text not null,
  extracted_text text,
  extracted_budget jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.spend_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete cascade,
  category text not null,
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  spent_on date not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete cascade,
  ai_report jsonb not null default '{}'::jsonb,
  totals jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists plans_user_id_idx on public.plans(user_id);
create index if not exists spend_entries_plan_id_idx on public.spend_entries(plan_id);
create index if not exists spend_entries_user_id_idx on public.spend_entries(user_id);
create index if not exists reports_plan_id_idx on public.reports(plan_id);
create index if not exists reports_user_id_idx on public.reports(user_id);

alter table public.plans enable row level security;
alter table public.spend_entries enable row level security;
alter table public.reports enable row level security;

drop policy if exists "plans_select_own" on public.plans;
drop policy if exists "plans_insert_own" on public.plans;
drop policy if exists "plans_update_own" on public.plans;
drop policy if exists "plans_delete_own" on public.plans;
drop policy if exists "spend_select_own" on public.spend_entries;
drop policy if exists "spend_insert_own" on public.spend_entries;
drop policy if exists "spend_update_own" on public.spend_entries;
drop policy if exists "spend_delete_own" on public.spend_entries;
drop policy if exists "reports_select_own" on public.reports;
drop policy if exists "reports_insert_own" on public.reports;
drop policy if exists "reports_delete_own" on public.reports;
drop policy if exists "plans_bucket_read_own" on storage.objects;
drop policy if exists "plans_bucket_insert_own" on storage.objects;
drop policy if exists "plans_bucket_delete_own" on storage.objects;

create policy "plans_select_own"
  on public.plans
  for select
  using (auth.uid() = user_id);

create policy "plans_insert_own"
  on public.plans
  for insert
  with check (auth.uid() = user_id);

create policy "plans_update_own"
  on public.plans
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "plans_delete_own"
  on public.plans
  for delete
  using (auth.uid() = user_id);

create policy "spend_select_own"
  on public.spend_entries
  for select
  using (auth.uid() = user_id);

create policy "spend_insert_own"
  on public.spend_entries
  for insert
  with check (auth.uid() = user_id);

create policy "spend_update_own"
  on public.spend_entries
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "spend_delete_own"
  on public.spend_entries
  for delete
  using (auth.uid() = user_id);

create policy "reports_select_own"
  on public.reports
  for select
  using (auth.uid() = user_id);

create policy "reports_insert_own"
  on public.reports
  for insert
  with check (auth.uid() = user_id);

create policy "reports_delete_own"
  on public.reports
  for delete
  using (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('plans', 'plans', false)
on conflict (id) do nothing;

create policy "plans_bucket_read_own"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'plans' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "plans_bucket_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'plans' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "plans_bucket_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'plans' and (storage.foldername(name))[1] = auth.uid()::text);
