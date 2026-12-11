-- TuneCraft — Phase 1 database setup.
-- Run this file in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
--
-- STORAGE NOTE: file buckets (for song audio, cover art, voice samples)
-- are created in the Supabase dashboard (Storage -> New bucket) in
-- Phase 2/3, not in SQL. Planned buckets: "songs" (private),
-- "covers" (public), "voices" (private).

-- ---------------------------------------------------------------------------
-- Helper: keep updated_at fresh on every update.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per user, created automatically on signup.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can delete their own profile" on public.profiles;
create policy "Users can delete their own profile"
  on public.profiles for delete
  using (auth.uid() = id);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- songs: generated songs (Phase 2). Private by default.
-- ---------------------------------------------------------------------------
create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Untitled song',
  prompt text,
  lyrics text,
  language text,
  status text not null default 'draft',
  audio_url text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.songs enable row level security;

-- Owners can do everything with their own songs.
drop policy if exists "Owners can manage their own songs" on public.songs;
create policy "Owners can manage their own songs"
  on public.songs for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- Anyone can read songs the owner made public.
drop policy if exists "Anyone can read public songs" on public.songs;
create policy "Anyone can read public songs"
  on public.songs for select
  using (is_public = true);

drop trigger if exists songs_set_updated_at on public.songs;
create trigger songs_set_updated_at
  before update on public.songs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- lyrics_drafts: lyrics written with the AI writer (Phase 2).
-- ---------------------------------------------------------------------------
create table if not exists public.lyrics_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Untitled lyrics',
  content text not null default '',
  language text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.lyrics_drafts enable row level security;

drop policy if exists "Owners can manage their own lyrics drafts" on public.lyrics_drafts;
create policy "Owners can manage their own lyrics drafts"
  on public.lyrics_drafts for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop trigger if exists lyrics_drafts_set_updated_at on public.lyrics_drafts;
create trigger lyrics_drafts_set_updated_at
  before update on public.lyrics_drafts
  for each row execute function public.set_updated_at();
