// /playlists — your playlists, Spotify-style. Create, open,
// export as a file, or import a playlist file. All on this
// device, no account needed.
"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Download, Heart, ListMusic, Play, Plus, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { usePlayer } from "@/lib/player";
import { useAllSongs } from "@/lib/useAllSongs";
import {
  createPlaylist,
  getPlaylists,
  getServerPlaylists,
  playlistCover,
  subscribePlaylists,
} from "@/lib/playlists";
import {
  getLikedSongs,
  getServerLikedSongs,
  subscribeLikedSongs,
} from "@/lib/listening";
import { exportPlaylistFile, importPlaylistFile } from "@/lib/playlistFile";
import { formatDuration } from "@/components/SongRow";

export default function PlaylistsPage() {
  return (
    <AppShell>
      <PlaylistsContent />
    </AppShell>
  );
}

function PlaylistsContent() {
  const { playQueue } = usePlayer();
  const { songs } = useAllSongs();
  const playlists = useSyncExternalStore(
    subscribePlaylists,
    getPlaylists,
    getServerPlaylists,
  );
  const liked = useSyncExternalStore(
    subscribeLikedSongs,
    getLikedSongs,
    getServerLikedSongs,
  );
  const [newName, setNewName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleImport(file: File | undefined) {
    if (!file) return;
    setNote(null);
    setError(null);
    const result = await importPlaylistFile(file);
    if (result.ok) setNote(result.message);
    else setError(result.message);
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="flex items-center gap-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
        <ListMusic className="h-8 w-8 text-violet-accent" aria-hidden />
        Your playlists
      </h1>
      <p className="mt-2 max-w-2xl text-muted">
        Make playlists from your songs, save them as a file, and import
        them on any device. Everything works without an account.
      </p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <label htmlFor="new-playlist-name" className="sr-only">
          New playlist name
        </label>
        <input
          id="new-playlist-name"
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newName.trim()) {
              createPlaylist(newName);
              setNewName("");
            }
          }}
          placeholder="New playlist name… e.g. Wedding favourites"
          className="flex-1 rounded-xl border border-border bg-surface px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-violet-accent"
        />
        <button
          type="button"
          disabled={!newName.trim()}
          onClick={() => {
            createPlaylist(newName);
            setNewName("");
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden /> Create playlist
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
        >
          <Upload className="h-4 w-4" aria-hidden /> Import file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          aria-label="Import a TuneCraft playlist file"
          className="hidden"
          onChange={(e) => void handleImport(e.target.files?.[0])}
        />
      </div>

      {note && (
        <p role="status" className="mt-4 text-sm text-emerald-400">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-coral-accent">
          {error}
        </p>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {/* Liked Songs card */}
        <article className="rounded-2xl border border-border bg-surface p-4">
          <Link href="/liked" className="flex items-center gap-4">
            <span
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-white"
              style={{ background: "linear-gradient(135deg,#4f46e5,#ec4899)" }}
            >
              <Heart className="h-7 w-7 fill-current" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-lg font-semibold">Liked Songs</span>
              <span className="block text-sm text-muted">
                {liked.length} song{liked.length === 1 ? "" : "s"}
              </span>
            </span>
          </Link>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={liked.length === 0}
              onClick={() => playQueue(liked.filter((s) => s.audioUrl), 0)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4" aria-hidden /> Play
            </button>
            <button
              type="button"
              disabled={liked.length === 0}
              onClick={() => exportPlaylistFile("Liked Songs", liked, "liked-songs")}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-4 w-4" aria-hidden /> Save as file
            </button>
          </div>
        </article>

        {playlists.map((playlist) => {
          const cover = playlistCover(playlist);
          const playlistSongs = playlist.songIds
            .map((id) => songs.find((song) => song.id === id))
            .filter((song) => song !== undefined);
          const totalSeconds = playlistSongs.reduce(
            (sum, song) => sum + (song.durationSeconds ?? 0),
            0,
          );
          return (
            <article
              key={playlist.id}
              className="rounded-2xl border border-border bg-surface p-4"
            >
              <Link href={`/playlists/${playlist.id}`} className="flex items-center gap-4">
                <span
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-bold text-white"
                  style={{ background: cover.background }}
                  aria-hidden
                >
                  {cover.initials}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-lg font-semibold">
                    {playlist.name}
                  </span>
                  <span className="block text-sm text-muted">
                    {playlist.songIds.length} song
                    {playlist.songIds.length === 1 ? "" : "s"}
                    {totalSeconds > 0 ? ` · ${formatDuration(totalSeconds)}` : ""}
                  </span>
                </span>
              </Link>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={playlistSongs.length === 0}
                  onClick={() =>
                    playQueue(
                      playlistSongs.filter((s) => s.status === "ready" && s.audioUrl),
                      0,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play className="h-4 w-4" aria-hidden /> Play
                </button>
                <button
                  type="button"
                  disabled={playlistSongs.length === 0}
                  onClick={() => exportPlaylistFile(playlist.name, playlistSongs)}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Download className="h-4 w-4" aria-hidden /> Save as file
                </button>
                <Link
                  href={`/playlists/${playlist.id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground"
                >
                  Open
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      {playlists.length === 0 && (
        <p className="mt-6 text-sm text-muted">
          No playlists yet. Create one above, or tap ⋯ on any song and choose
          &ldquo;Add to playlist&rdquo;.
        </p>
      )}
    </div>
  );
}
