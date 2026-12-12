// /library — the user's songs (Phase 2).
// Merges songs saved in Supabase (GET /api/songs) with songs
// saved on this device (localStorage), newest first. Search,
// filters, play, download, rename, favourite and delete — all
// real, all against the same data the player uses.
"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Check,
  Download,
  FileText,
  Heart,
  Library,
  Loader2,
  Pencil,
  Play,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { usePlayer } from "@/lib/player";
import type { Song } from "@/lib/ai/types";
import {
  deleteSessionSong,
  getServerSessionSongs,
  getSessionSongs,
  subscribeSessionSongs,
  updateSessionSong,
} from "@/lib/sessionSongs";
import {
  audioExtension,
  downloadLrc,
  downloadLyricsTxt,
  downloadMp3,
} from "@/lib/downloads";
import { SongActions } from "@/components/SongActions";
import {
  deletePlaylist,
  getPlaylists,
  getServerPlaylists,
  playlistCover,
  renamePlaylist,
  subscribePlaylists,
} from "@/lib/playlists";
import { Download as DownloadIcon, ListMusic, Shuffle } from "lucide-react";
import { RecentlyPlayed } from "@/components/RecentlyPlayed";
import { ImportAudio, ListeningStats, RadioStations } from "@/components/DiscoveryTools";
import { deleteLocalAudio, isLocalImportedSong, localAudioIdForSong } from "@/lib/localAudio";
import { SongMenu } from "@/components/SongMenu";
import { formatDuration } from "@/components/SongRow";
import { exportPlaylistFile } from "@/lib/playlistFile";
import {
  getLikedSongs,
  getServerLikedSongs,
  subscribeLikedSongs,
  toggleLikedSong,
} from "@/lib/listening";

type Filter = "all" | "favourites" | "ready";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "favourites", label: "Favourites" },
  { value: "ready", label: "Ready only" },
];

function statusBadgeClass(status: Song["status"]): string {
  switch (status) {
    case "ready":
      return "bg-emerald-400/15 text-emerald-400";
    case "failed":
      return "bg-coral-accent/15 text-coral-accent";
    default:
      return "bg-amber-400/15 text-amber-400";
  }
}

function statusLabel(status: Song["status"]): string {
  switch (status) {
    case "queued":
      return "Queued";
    case "generating":
      return "Generating";
    case "saving":
      return "Saving";
    case "ready":
      return "Ready";
    case "failed":
      return "Failed";
  }
}

export default function LibraryPage() {
  return (
    <AppShell>
      <LibraryContent />
    </AppShell>
  );
}

// Inner content, inside AppShell — so usePlayer() has its provider.
function LibraryContent() {
  const { playQueue, currentSong, isPlaying } = usePlayer();
  const sessionSongs = useSyncExternalStore(
    subscribeSessionSongs,
    getSessionSongs,
    getServerSessionSongs,
  );
  const [dbSongs, setDbSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const playlists = useSyncExternalStore(
    subscribePlaylists,
    getPlaylists,
    getServerPlaylists,
  );
  const likedSongs = useSyncExternalStore(
    subscribeLikedSongs,
    getLikedSongs,
    getServerLikedSongs,
  );

  function refetchDbSongs() {
    fetch("/api/songs")
      .then((res) => (res.ok ? res.json() : { songs: [] }))
      .then((body: unknown) => {
        const songs = (body as { songs?: Song[] }).songs;
        setDbSongs(Array.isArray(songs) ? songs : []);
      })
      .catch(() => undefined);
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/songs")
      .then((res) => (res.ok ? res.json() : { songs: [] }))
      .then((body: unknown) => {
        if (cancelled) return;
        const songs = (body as { songs?: Song[] }).songs;
        setDbSongs(Array.isArray(songs) ? songs : []);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setDbSongs([]);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // DB songs win over a same-id device copy; newest first.
  const songs = useMemo(() => {
    const byId = new Map<string, Song>();
    [...sessionSongs, ...dbSongs].forEach((song) => byId.set(song.id, song));
    return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sessionSongs, dbSongs]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return songs.filter((song) => {
      if (filter === "favourites" && !song.isFavorite) return false;
      if (filter === "ready" && song.status !== "ready") return false;
      if (!query) return true;
      return (
        song.title.toLowerCase().includes(query) ||
        song.lyrics.toLowerCase().includes(query)
      );
    });
  }, [songs, search, filter]);

  async function toggleFavourite(song: Song) {
    // Liked Songs (device) always works, account or not.
    toggleLikedSong(song);
    const next = !song.isFavorite;
    if (song.source === "db") {
      setBusyId(song.id);
      try {
        const res = await fetch(`/api/songs/${song.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isFavorite: next }),
        });
        if (res.ok) {
          const updated = (await res.json()) as Song;
          setDbSongs((prev) => prev.map((s) => (s.id === song.id ? updated : s)));
        }
      } catch {
        // Keep the old state; the toggle simply did not save.
      } finally {
        setBusyId(null);
      }
    } else {
      updateSessionSong(song.id, { isFavorite: next });
    }
  }

  async function saveRename(song: Song) {
    const title = editTitle.trim();
    if (!title) {
      setEditingId(null);
      return;
    }
    if (song.source === "db") {
      setBusyId(song.id);
      try {
        const res = await fetch(`/api/songs/${song.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title }),
        });
        if (res.ok) {
          const updated = (await res.json()) as Song;
          setDbSongs((prev) => prev.map((s) => (s.id === song.id ? updated : s)));
        }
      } catch {
        // Keep the old title; the rename did not save.
      } finally {
        setBusyId(null);
      }
    } else {
      updateSessionSong(song.id, { title });
    }
    setEditingId(null);
  }

  async function handleDelete(song: Song) {
    if (!window.confirm(`Delete "${song.title}"? This cannot be undone.`)) return;
    if (song.source === "db") {
      setBusyId(song.id);
      try {
        const res = await fetch(`/api/songs/${song.id}`, { method: "DELETE" });
        if (res.ok) setDbSongs((prev) => prev.filter((s) => s.id !== song.id));
      } catch {
        // The song stays; the delete did not go through.
      } finally {
        setBusyId(null);
      }
    } else {
      deleteSessionSong(song.id);
      const localId = localAudioIdForSong(song);
      if (localId) void deleteLocalAudio(localId);
    }
  }

  async function handleDownloadMp3(song: Song) {
    setDownloadNote(null);
    const result = await downloadMp3(song);
    if (result === "opened") {
      setDownloadNote(
        "Your browser opened the audio instead of saving it — use its menu to save the file.",
      );
    } else if (result === "failed") {
      setDownloadNote("That song has no audio file to download yet.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Your library
      </h1>
        <p className="mt-2 text-muted">
          Every song you generate lives here on this device — no account
          needed. Songs are private by default.
        </p>

        <ImportAudio />
        <ListeningStats />
        <RadioStations />
        <RecentlyPlayed />

        {/* Liked Songs shortcut */}
        <Link
          href="/liked"
          className="mt-6 flex items-center gap-4 rounded-2xl p-4 text-white transition-opacity duration-200 hover:opacity-90"
          style={{ background: "linear-gradient(135deg,#4f46e5,#ec4899)" }}
        >
          <Heart className="h-8 w-8 fill-current" aria-hidden />
          <span>
            <span className="block font-display text-lg font-bold">Liked Songs</span>
            <span className="block text-sm text-white/85">
              {likedSongs.length} song{likedSongs.length === 1 ? "" : "s"} you
              hearted
            </span>
          </span>
        </Link>

        {playlists.length > 0 && (
          <section aria-label="Your playlists" className="mt-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <ListMusic className="h-5 w-5" aria-hidden /> Playlists
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {playlists.map((playlist) => {
                const playlistSongs = playlist.songIds
                  .map((id) => songs.find((song) => song.id === id))
                  .filter(
                    (song): song is Song =>
                      Boolean(song) && song?.status === "ready",
                  );
                const cover = playlistCover(playlist);
                const totalSeconds = playlistSongs.reduce(
                  (sum, song) => sum + (song.durationSeconds ?? 0),
                  0,
                );
                return (
                  <li
                    key={playlist.id}
                    className="rounded-2xl border border-border bg-surface p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/playlists/${playlist.id}`}
                        className="flex min-w-0 items-center gap-3"
                      >
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display font-bold text-white"
                          style={{ background: cover.background }}
                          aria-hidden
                        >
                          {cover.initials}
                        </span>
                        <span className="truncate font-display font-semibold">
                          {playlist.name}
                        </span>
                      </Link>
                      <span className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Rename playlist ${playlist.name}`}
                          onClick={() => {
                            const name = window.prompt(
                              "New playlist name",
                              playlist.name,
                            );
                            if (name) renamePlaylist(playlist.id, name);
                          }}
                          className="rounded-lg p-2 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                        >
                          <Pencil className="h-4 w-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete playlist ${playlist.name}`}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete playlist "${playlist.name}"? Songs stay in your library.`,
                              )
                            ) {
                              deletePlaylist(playlist.id);
                            }
                          }}
                          className="rounded-lg p-2 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-muted">
                      {playlist.songIds.length} songs
                      {totalSeconds > 0 ? ` · ${formatDuration(totalSeconds)}` : ""}
                      {playlistSongs.length < playlist.songIds.length
                        ? ` · ${playlistSongs.length} ready to play`
                        : ""}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={playlistSongs.length === 0}
                        onClick={() => playQueue(playlistSongs, 0)}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Play className="h-4 w-4" aria-hidden /> Play
                      </button>
                      <button
                        type="button"
                        disabled={playlistSongs.length === 0}
                        onClick={() =>
                          playQueue(
                            playlistSongs,
                            Math.floor(Math.random() * playlistSongs.length),
                          )
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Shuffle className="h-4 w-4" aria-hidden /> Shuffle
                      </button>
                      <button
                        type="button"
                        disabled={playlistSongs.length === 0}
                        onClick={() => exportPlaylistFile(playlist.name, playlistSongs)}
                        className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <DownloadIcon className="h-4 w-4" aria-hidden /> Save as file
                      </button>
                      <Link
                        href={`/playlists/${playlist.id}`}
                        className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground"
                      >
                        Open
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Search + filters */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search songs</span>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title or lyrics…"
              className="w-full rounded-xl border border-border bg-surface py-3 pl-10 pr-4 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent"
            />
          </label>
          <div className="flex gap-2" role="group" aria-label="Filter songs">
            {FILTERS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
                className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 ${
                  filter === value
                    ? "border-violet-accent bg-violet-accent/10 text-foreground"
                    : "border-border bg-surface text-muted hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {downloadNote && (
          <p role="status" className="mt-4 text-sm text-muted">
            {downloadNote}
          </p>
        )}

        {loading ? (
          <p role="status" className="mt-10 flex items-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Loading your songs…
          </p>
        ) : songs.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-border bg-surface p-8 text-center">
            <Library className="mx-auto h-8 w-8 text-muted" aria-hidden />
            <p className="mt-4 font-display text-lg font-semibold">
              No songs yet — generate your first song, or import your own audio above.
            </p>
            <p className="mt-2 text-sm text-muted">
              Describe a song, pick instruments and language, and TuneCraft sings it for you — free.
            </p>
            <Link
              href="/create"
              className="mt-5 inline-block rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
            >
              Go to Create
            </Link>
          </div>
        ) : visible.length === 0 ? (
          <p className="mt-10 text-sm text-muted">
            No songs match that search or filter. Try a different word, or clear the filter.
          </p>
        ) : (
          <>
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!visible.some((song) => song.status === "ready" && (song.audioUrl || song.audioPath))}
              onClick={() => {
                const ready = visible.filter(
                  (song) => song.status === "ready" && (song.audioUrl || song.audioPath),
                );
                if (ready.length > 0) playQueue(ready, 0);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4" aria-hidden /> Play all
            </button>
            <button
              type="button"
              disabled={!visible.some((song) => song.status === "ready" && (song.audioUrl || song.audioPath))}
              onClick={() => {
                const ready = visible.filter(
                  (song) => song.status === "ready" && (song.audioUrl || song.audioPath),
                );
                if (ready.length > 0) {
                  playQueue(ready, Math.floor(Math.random() * ready.length));
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Shuffle className="h-4 w-4" aria-hidden /> Shuffle
            </button>
          </div>
          <ul className="mt-4 space-y-3">
            {visible.map((song, index) => {
              const isCurrent = currentSong?.id === song.id;
              const canDownload = Boolean(song.audioUrl || song.audioPath);
              return (
                <li
                  key={song.id}
                  className="rounded-2xl border border-border bg-surface p-4 sm:p-5"
                >
                  <div className="flex items-start gap-3">
                    {song.coverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={song.coverUrl}
                        loading="lazy"
                        decoding="async"
                        alt={`Cover art for ${song.title}`}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => playQueue(visible, index)}
                      disabled={song.status !== "ready" || !canDownload}
                      aria-label={`Play ${song.title}`}
                      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-brand text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Play
                        className="h-4 w-4 fill-current"
                        aria-hidden
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      {editingId === song.id ? (
                        <span className="flex items-center gap-2">
                          <label htmlFor={`rename-${song.id}`} className="sr-only">
                            New title
                          </label>
                          <input
                            id={`rename-${song.id}`}
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void saveRename(song);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            autoFocus
                            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-violet-accent"
                          />
                          <button
                            type="button"
                            onClick={() => void saveRename(song)}
                            aria-label="Save new title"
                            className="rounded-lg p-1.5 text-emerald-400 transition-colors duration-200 hover:bg-surface-2"
                          >
                            <Check className="h-4 w-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel rename"
                            className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                          >
                            <X className="h-4 w-4" aria-hidden />
                          </button>
                        </span>
                      ) : (
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base font-semibold">
                            {song.title}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(song.status)}`}
                          >
                            {statusLabel(song.status)}
                          </span>
                          {isCurrent && isPlaying && (
                            <span className="rounded-full bg-violet-accent/15 px-2.5 py-0.5 text-xs font-medium text-violet-accent">
                              Playing
                            </span>
                          )}
                        </span>
                      )}
                      <p className="mt-1 text-sm text-muted">
                        {song.language}
                        {song.styleTags.length > 0 ? ` · ${song.styleTags.join(", ")}` : ""}
                        {isLocalImportedSong(song)
                          ? " · Imported from this device"
                          : song.source === "local"
                            ? " · On this device"
                            : ""}
                        {` · ${new Date(song.createdAt).toLocaleDateString()}`}
                      </p>
                      {song.status === "failed" && song.error && (
                        <p className="mt-2 text-sm text-coral-accent">{song.error}</p>
                      )}
                    </div>
                    <span className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(song.id);
                          setEditTitle(song.title);
                        }}
                        aria-label={`Rename ${song.title}`}
                        className="rounded-lg p-2 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleFavourite(song)}
                        disabled={busyId === song.id}
                        aria-label={
                          song.isFavorite ||
                          likedSongs.some((item) => item.id === song.id)
                            ? `Remove ${song.title} from Liked Songs`
                            : `Add ${song.title} to Liked Songs`
                        }
                        aria-pressed={
                          song.isFavorite ||
                          likedSongs.some((item) => item.id === song.id)
                        }
                        className={`rounded-lg p-2 transition-colors duration-200 hover:bg-surface-2 ${
                          song.isFavorite ||
                          likedSongs.some((item) => item.id === song.id)
                            ? "text-coral-accent"
                            : "text-muted hover:text-foreground"
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            song.isFavorite ||
                            likedSongs.some((item) => item.id === song.id)
                              ? "fill-current"
                              : ""
                          }`}
                          aria-hidden
                        />
                      </button>
                      <SongMenu song={song} queueContext={visible} />
                      <button
                        type="button"
                        onClick={() => void handleDelete(song)}
                        disabled={busyId === song.id}
                        aria-label={`Delete ${song.title}`}
                        className="rounded-lg p-2 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 pl-13">
                    <button
                      type="button"
                      onClick={() => void handleDownloadMp3(song)}
                      disabled={!canDownload}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden />
                      {audioExtension(song).toUpperCase()}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadLyricsTxt(song)}
                      disabled={!song.lyrics}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden />
                      Lyrics (TXT)
                    </button>
                    {song.lrc && (
                      <button
                        type="button"
                        onClick={() => downloadLrc(song)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-medium transition-colors duration-200 hover:text-foreground"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden />
                        Lyrics (LRC)
                      </button>
                    )}
                  </div>
                  <SongActions song={song} onLibraryChanged={refetchDbSongs} />
                </li>
              );
            })}
          </ul>
          </>
        )}
    </div>
  );
}
