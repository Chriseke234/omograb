-- ============================================================================
-- OMOGRAB (ChrisBuilds Ecosystem) — Initial Supabase PostgreSQL Schema
-- Run via Supabase SQL Editor or `supabase db push`
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. User Profiles (synced with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  avatar_url text,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'pro', 'studio')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Media Assets (uploaded files & authorised external imports)
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  title text not null,
  source_type text not null check (source_type in ('upload', 'unsplash', 'youtube_oembed', 'cloud_drive', 'studio_export')),
  media_kind text not null check (media_kind in ('image', 'video', 'audio')),
  mime_type text not null,
  file_size_bytes bigint not null default 0,
  width integer,
  height integer,
  duration_seconds numeric(10, 3),
  storage_path text,
  external_url text,
  attribution_text text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Processing Jobs (scalable queue tracking for Quick Tools, AI Clipping & Exports)
create table if not exists public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  asset_id uuid references public.media_assets (id) on delete set null,
  job_type text not null check (
    job_type in (
      'image_convert',
      'video_trim',
      'frame_extract',
      'audio_extract',
      'ai_clip_analyze',
      'studio_render',
      'media_import'
    )
  ),
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed')),
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  engine text not null default 'local_browser',
  input_params jsonb not null default '{}'::jsonb,
  output_result jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. AI Clipping Segments
create table if not exists public.clip_segments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  asset_id uuid references public.media_assets (id) on delete cascade,
  job_id uuid references public.processing_jobs (id) on delete set null,
  title text not null,
  start_seconds numeric(10, 3) not null,
  end_seconds numeric(10, 3) not null,
  energy_score integer not null default 0 check (energy_score >= 0 and energy_score <= 100),
  caption_text text not null default '',
  focal_x numeric(4, 3) not null default 0.5,
  engine_source text not null default 'acoustic_local',
  created_at timestamptz not null default now()
);

-- 5. Creative Studio Projects
create table if not exists public.studio_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null,
  preset_key text not null default 'youtube_thumb',
  canvas_width integer not null default 1280,
  canvas_height integer not null default 720,
  state_json jsonb not null default '{}'::jsonb,
  thumbnail_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Authorised External Integration Connections (stores non-secret metadata & status)
create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  provider text not null check (provider in ('unsplash', 'youtube', 'google_drive', 'dropbox')),
  account_label text,
  scopes text[] not null default '{}',
  status text not null default 'disconnected' check (status in ('connected', 'disconnected', 'expired')),
  connected_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- Indexes for fast queries
create index if not exists idx_media_assets_user_created on public.media_assets (user_id, created_at desc);
create index if not exists idx_processing_jobs_user_status on public.processing_jobs (user_id, status, created_at desc);
create index if not exists idx_clip_segments_asset on public.clip_segments (asset_id, start_seconds);
create index if not exists idx_studio_projects_user_updated on public.studio_projects (user_id, updated_at desc);

-- Updated-at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_processing_jobs_updated on public.processing_jobs;
create trigger trg_processing_jobs_updated before update on public.processing_jobs
  for each row execute function public.set_updated_at();

drop trigger if exists trg_studio_projects_updated on public.studio_projects;
create trigger trg_studio_projects_updated before update on public.studio_projects
  for each row execute function public.set_updated_at();

drop trigger if exists trg_integration_connections_updated on public.integration_connections;
create trigger trg_integration_connections_updated before update on public.integration_connections
  for each row execute function public.set_updated_at();

-- Enable Row Level Security (RLS) on every table
alter table public.profiles enable row level security;
alter table public.media_assets enable row level security;
alter table public.processing_jobs enable row level security;
alter table public.clip_segments enable row level security;
alter table public.studio_projects enable row level security;
alter table public.integration_connections enable row level security;

-- RLS Policies: Authenticated users only read/write their own rows
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);

create policy "media_assets_all_own" on public.media_assets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "processing_jobs_all_own" on public.processing_jobs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "clip_segments_all_own" on public.clip_segments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "studio_projects_all_own" on public.studio_projects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "integration_connections_all_own" on public.integration_connections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Storage bucket for user media uploads & exports (idempotent)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'omograb-media',
  'omograb-media',
  false,
  104857600,
  array['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'video/mp4', 'video/webm', 'audio/wav', 'audio/mpeg', 'audio/ogg']
)
on conflict (id) do nothing;
