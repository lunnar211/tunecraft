// /playlists/[id] — one playlist: play, shuffle, reorder,
// remove songs, rename, delete, export as a file.
"use client";

import { Suspense, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  Pencil,
  Play,
  Shuffle,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SongRow, formatDuration, randomStartIndex } from "@/components/SongRow";
import { usePlayer } from "@/lib/player";
import { useAllSongs } from "@/lib/useAllSongs";
import {
  deletePlaylist,
  getPlaylists,
  getServerPlaylists,
  moveSongInPlaylist,
  playlistCover,
  removeSongFromPlaylist,
  renamePlaylist,
  subscribePlaylists,
} from "@/lib/playlists";
import { exportPlaylistFile } from "@/lib/playlistFile";

export default function PlaylistDetailPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted">Loading playlist…</p>}>
      <AppShell>
        <PlaylistDetailContent />
      </AppShell>
    </Suspense>
  );
}

function PlaylistDetailContent() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const { playQueue, shuffle, toggleShuffle } = usePlayer();
  const { songs, loading } = useAllSongs();
  const playlists = useSyncExternalStore(
    subscribePlaylists,
    getPlaylists,
    getServerPlaylists,
  );
  const [note, setNote] = useState<string | null>(null);

  const playlist = playlists.find((item) => item.id === id);

  if (!playlist) {
    return (
      <div className="mx-auto max-w-3xl">
        <Link
          href="/playlists"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted transition-colors duration-200 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> All playlists
        </Link>
        <div className="mt-8 rounded-2xl border border-border bg-surface p-8 text-center">
          <p className="font-display text-lg font-semibold">
            This playlist does not exist on this device.
          </p>
          <p className="mt-2 text-sm text-muted">
            It may have been deleted, or created on another device. Import its
            playlist file on the Playlists page to bring it back.
          </p>
        </div>
      </div>
    );
  }

  const cover = playlistCover(playlist);
  const playlistSongs = playlist.songIds
    .map((songId) => songs.find((song) => song.id === songId))
    .filter((song) => song !== undefined);
  const playable = playlistSongs.filter(
    (song) => song.status === "ready" && song.audioUrl,
  );
  const totalSeconds = playlistSongs.reduce(
    (sum, song) => sum + (song.durationSeconds ?? 0),
    0,
  );

  function playAll(shuffleFirst: boolean) {
    if (playable.length === 0) return;
    if (shuffleFirst && !shuffle) toggleShuffle();
    if (!shuffleFirst && shuffle) toggleShuffle();
    const start = shuffleFirst ? randomStartIndex(playable.length) : 0;
    playQueue(playable, start);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/playlists"
        className="inline-flex items-center gap-2 text-sm font-medium text-muted transition-colors duration-200 hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> All playlists
      </Link>

      <div className="mt-4 flex flex-col gap-4 rounded-3xl border border-border bg-surface p-6 sm:flex-row sm:items-center">
        <span
          className="flex h-24 w-24 shrink-0 items-center justify-center rounded-3xl font-display text-3xl font-bold text-white"
          style={{ background: cover.background }}
          aria-hidden
        >
          {cover.initials}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-3xl font-bold tracking-tight">
            {playlist.name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {playlist.songIds.length} song{playlist.songIds.length === 1 ? "" : "s"}
            {totalSeconds > 0 ? ` · ${formatDuration(totalSeconds)} total` : ""}
            {playable.length < playlistSongs.length
              ? ` · ${playable.length} ready to play`
              : ""}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={playable.length === 0}
              onClick={() => playAll(false)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden /> Play
            </button>
            <button
              type="button"
              disabled={playable.length === 0}
              onClick={() => playAll(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Shuffle className="h-4 w-4" aria-hidden /> Shuffle
            </button>
            <button
              type="button"
              disabled={playlistSongs.length === 0}
              onClick={() => {
                exportPlaylistFile(playlist.name, playlistSongs);
                setNote("Playlist saved as a file. Import it on the Playlists page on any device.");
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-5 py-3 text-sm font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-4 w-4" aria-hidden /> Save as file
            </button>
            <button
              type="button"
              onClick={() => {
                const name = window.prompt("New playlist name", playlist.name);
                if (name) renamePlaylist(playlist.id, name);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-medium transition-colors duration-200 hover:text-foreground"
            >
              <Pencil className="h-4 w-4" aria-hidden /> Rename
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Delete playlist "${playlist.name}"? Songs stay in your library.`,
                  )
                ) {
                  deletePlaylist(playlist.id);
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-medium text-muted transition-colors duration-200 hover:text-foreground"
            >
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </button>
          </div>
        </div>
      </div>

      {note && (
        <p role="status" className="mt-4 text-sm text-emerald-400">
          {note}
        </p>
      )}

      {loading && playlistSongs.length === 0 ? (
        <p role="status" className="mt-8 text-sm text-muted">
          Loading songs…
        </p>
      ) : playlistSongs.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-border bg-surface p-8 text-center">
          <p className="font-display text-lg font-semibold">This playlist is empty.</p>
          <p className="mt-2 text-sm text-muted">
            Tap ⋯ on any song in your library and choose &ldquo;Add to
            playlist&rdquo;.
          </p>
          <Link
            href="/library"
            className="mt-5 inline-block rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
          >
            Go to Library
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {playlistSongs.map((song, index) => (
            <SongRow
              key={song.id}
              song={song}
              queueContext={playlistSongs}
              index={index}
              trailing={
                <span className="flex shrink-0 items-center">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveSongInPlaylist(playlist.id, song.id, -1)}
                    aria-label={`Move ${song.title} up`}
                    className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={index === playlistSongs.length - 1}
                    onClick={() => moveSongInPlaylist(playlist.id, song.id, 1)}
                    aria-label={`Move ${song.title} down`}
                    className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSongFromPlaylist(playlist.id, song.id)}
                    aria-label={`Remove ${song.title} from playlist`}
                    className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </span>
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}
