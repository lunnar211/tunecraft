-- TuneCraft — Phase 2 database changes.
-- Run this file in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- It only ADDS columns and indexes; nothing is deleted or renamed.
--
-- STORAGE: create the "songs" bucket in the Supabase dashboard
-- (Storage -> New bucket, name "songs", PRIVATE) before expecting
-- songs to be stored in your own library. If the bucket is missing,
-- songs still play from the music provider's link and the app says
-- so honestly. The storage rules below are safe to run before the
-- bucket exists — they simply match nothing until it does.

-- ---------------------------------------------------------------------------
-- songs: extra fields for Phase 2 generation.
-- status values: queued, generating, saving, ready, failed.
-- (The Phase 1 default 'draft' is kept for old rows only.)
-- ---------------------------------------------------------------------------
alter table public.songs
  add column if not exists style_tags text[] not null default '{}',
  add column if not exists mood text,
  add column if not exists voice text,
  add column if not exists tempo integer,
  add column if not exists song_key text,
  add column if not exists duration_seconds integer,
  add column if not exists instrumental boolean not null default false,
  add column if not exists provider text,
  add column if not exists provider_task_id text,
  add column if not exists audio_path text,
  add column if not exists cover_url text,
  add column if not exists lrc text,
  add column if not exists error text,
  add column if not exists is_favorite boolean not null default false;

create index if not exists songs_owner_created_idx
  on public.songs (owner_id, created_at desc);
create index if not exists songs_provider_task_idx
  on public.songs (provider_task_id)
  where provider_task_id is not null;

-- ---------------------------------------------------------------------------
-- lyrics_drafts: extra fields for the Phase 2 writer.
-- ---------------------------------------------------------------------------
alter table public.lyrics_drafts
  add column if not exists genre text,
  add column if not exists mood text,
  add column if not exists style_tags text[] not null default '{}';

-- ---------------------------------------------------------------------------
-- Storage rules for the private "songs" bucket.
-- Files live under a folder named after the owner's user id:
--   songs/<user-id>/<song-id>.mp3
-- Only the owner can read, add, change or delete their own files.
-- ---------------------------------------------------------------------------
drop policy if exists "Owners can read their own song files" on storage.objects;
create policy "Owners can read their own song files"
  on storage.objects for select
  using (
    bucket_id = 'songs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners can upload their own song files" on storage.objects;
create policy "Owners can upload their own song files"
  on storage.objects for insert
  with check (
    bucket_id = 'songs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners can update their own song files" on storage.objects;
create policy "Owners can update their own song files"
  on storage.objects for update
  using (
    bucket_id = 'songs'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'songs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners can delete their own song files" on storage.objects;
create policy "Owners can delete their own song files"
  on storage.objects for delete
  using (
    bucket_id = 'songs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
