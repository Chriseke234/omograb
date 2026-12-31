-- ============================================================================
-- OMOGRAB — Admin Role & Platform-Wide Analytics / Audit Telemetry
-- Run via Supabase SQL Editor or `supabase db push`
-- ============================================================================

-- 1. Add role column to profiles (default 'user', promote configured admin)
alter table public.profiles
  add column if not exists role text not null default 'user'
  check (role in ('user', 'admin'));

update public.profiles
set role = 'admin'
where lower(email) = 'ekechristopher56@gmail.com';

-- Automatically sync new auth.users signups into public.profiles
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, ''), '@', 1)),
    case when lower(coalesce(new.email, '')) = 'ekechristopher56@gmail.com' then 'admin' else 'user' end
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

-- Backfill any existing auth.users into public.profiles
insert into public.profiles (id, email, display_name, role)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(u.raw_user_meta_data->>'full_name', split_part(coalesce(u.email, ''), '@', 1)),
  case when lower(coalesce(u.email, '')) = 'ekechristopher56@gmail.com' then 'admin' else 'user' end
from auth.users u
on conflict (id) do update
  set role = case
    when lower(public.profiles.email) = 'ekechristopher56@gmail.com' then 'admin'
    else public.profiles.role
  end;

-- 2. Platform-Wide Event & Audit Log Table
create table if not exists public.app_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  category text not null default 'general',
  provider text,
  path text,
  user_id uuid references auth.users (id) on delete set null,
  user_email text,
  device_type text not null default 'unknown',
  os_family text not null default 'unknown',
  browser text not null default 'unknown',
  status text not null default 'success' check (status in ('success', 'error', 'info')),
  duration_ms integer,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_events_created on public.app_events (created_at desc);
create index if not exists idx_app_events_type_created on public.app_events (event_type, created_at desc);
create index if not exists idx_app_events_provider_created on public.app_events (provider, created_at desc);
create index if not exists idx_app_events_status_created on public.app_events (status, created_at desc);

-- Enable RLS on app_events
alter table public.app_events enable row level security;

-- Helper function to check whether current authenticated user is an admin
create or replace function public.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and (p.role = 'admin' or lower(p.email) = 'ekechristopher56@gmail.com')
  );
$$;

-- Only admins can read platform-wide analytics events directly via user JWT
drop policy if exists "app_events_admin_select" on public.app_events;
create policy "app_events_admin_select" on public.app_events
  for select using (public.is_current_user_admin());

-- Allow admins to read all profiles, jobs, and studio projects for platform oversight
drop policy if exists "profiles_admin_select_all" on public.profiles;
create policy "profiles_admin_select_all" on public.profiles
  for select using (public.is_current_user_admin());

drop policy if exists "processing_jobs_admin_select_all" on public.processing_jobs;
create policy "processing_jobs_admin_select_all" on public.processing_jobs
  for select using (public.is_current_user_admin());

drop policy if exists "studio_projects_admin_select_all" on public.studio_projects;
create policy "studio_projects_admin_select_all" on public.studio_projects
  for select using (public.is_current_user_admin());
