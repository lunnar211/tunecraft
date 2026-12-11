// Liked Songs + Recently Played, stored on this device.
// No account needed: full song snapshots are kept so liked and
// recently played songs stay playable for guests, including
// songs imported from a playlist file. Same tiny-store pattern
// as sessionSongs/playlists (useSyncExternalStore, cached
// snapshots so React never loops).
import type { Song } from "@/lib/ai/types";

function isSong(value: unknown): value is Song {
  if (typeof value !== "object" || value === null) return false;
  const song = value as Partial<Song>;
  return (
    typeof song.id === "string" &&
    typeof song.title === "string" &&
    typeof song.createdAt === "string"
  );
}

function makeStore<T>(key: string, validate: (value: unknown) => value is T) {
  const listeners = new Set<() => void>();
  const EMPTY: T[] = [];
  let cachedRaw: string | null | undefined;
  let cached: T[] = EMPTY;

  function get(): T[] {
    if (typeof window === "undefined") return EMPTY;
    try {
      const raw = localStorage.getItem(key);
      if (raw === cachedRaw) return cached;
      cachedRaw = raw;
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      cached = Array.isArray(parsed) ? parsed.filter(validate) : EMPTY;
      return cached;
    } catch {
      return EMPTY;
    }
  }

  function write(next: T[]) {
    cached = next;
    try {
      const raw = JSON.stringify(next);
      localStorage.setItem(key, raw);
      cachedRaw = raw;
    } catch {
      // Storage full/blocked — still works for this session.
      cachedRaw = undefined;
    }
    listeners.forEach((listener) => listener());
  }

  return {
    get,
    write,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getServer(): T[] {
      return EMPTY;
    },
  };
}

/* ---------------- Liked Songs ---------------- */

const likedStore = makeStore<Song>("tunecraft-liked-songs", isSong);

export const subscribeLikedSongs = likedStore.subscribe;
export const getLikedSongs = likedStore.get;
export const getServerLikedSongs = likedStore.getServer;

export function isLiked(songId: string): boolean {
  return likedStore.get().some((song) => song.id === songId);
}

/** Heart/unheart a song. Returns the new liked state. */
export function toggleLikedSong(song: Song): boolean {
  const current = likedStore.get();
  if (current.some((item) => item.id === song.id)) {
    likedStore.write(current.filter((item) => item.id !== song.id));
    return false;
  }
  likedStore.write([{ ...song, isFavorite: true }, ...current]);
  return true;
}

export function removeLikedSong(songId: string) {
  likedStore.write(likedStore.get().filter((song) => song.id !== songId));
}

/** Merge imported liked songs in (used by playlist-file import). */
export function addLikedSongs(songs: Song[]) {
  const current = likedStore.get();
  const known = new Set(current.map((song) => song.id));
  const fresh = songs.filter((song) => !known.has(song.id));
  if (fresh.length > 0) {
    likedStore.write([
      ...fresh.map((song) => ({ ...song, isFavorite: true })),
      ...current,
    ]);
  }
}

/* ---------------- Recently Played ---------------- */

export type RecentPlay = { song: Song; playedAt: string };

function isRecentPlay(value: unknown): value is RecentPlay {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Partial<RecentPlay>;
  return isSong(entry.song) && typeof entry.playedAt === "string";
}

const recentStore = makeStore<RecentPlay>("tunecraft-recently-played", isRecentPlay);
const RECENT_LIMIT = 30;

export const subscribeRecentlyPlayed = recentStore.subscribe;
export const getRecentlyPlayed = recentStore.get;
export const getServerRecentlyPlayed = recentStore.getServer;

export function recordPlay(song: Song) {
  if (!song.audioUrl) return;
  const rest = recentStore.get().filter((entry) => entry.song.id !== song.id);
  recentStore.write(
    [{ song, playedAt: new Date().toISOString() }, ...rest].slice(0, RECENT_LIMIT),
  );
}

export function clearRecentlyPlayed() {
  recentStore.write([]);
}

/* ---------------- Listening stats (this device only) ---------------- */

export type PlayStat = {
  song: Song;
  plays: number;
  listenedSeconds: number;
  lastPlayedAt: string;
};

function isPlayStat(value: unknown): value is PlayStat {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Partial<PlayStat>;
  return (
    isSong(entry.song) &&
    typeof entry.plays === "number" &&
    Number.isFinite(entry.plays) &&
    entry.plays >= 0 &&
    typeof entry.listenedSeconds === "number" &&
    Number.isFinite(entry.listenedSeconds) &&
    entry.listenedSeconds >= 0 &&
    typeof entry.lastPlayedAt === "string"
  );
}

const statsStore = makeStore<PlayStat>("tunecraft-play-stats", isPlayStat);
export const subscribePlayStats = statsStore.subscribe;
export const getPlayStats = statsStore.get;
export const getServerPlayStats = statsStore.getServer;

function upsertStat(song: Song, patch: Partial<PlayStat>) {
  const current = statsStore.get();
  const existing = current.find((entry) => entry.song.id === song.id);
  const next: PlayStat = {
    song,
    plays: existing?.plays ?? 0,
    listenedSeconds: existing?.listenedSeconds ?? 0,
    lastPlayedAt: existing?.lastPlayedAt ?? new Date().toISOString(),
    ...patch,
  };
  statsStore.write([
    next,
    ...current.filter((entry) => entry.song.id !== song.id),
  ].slice(0, 500));
}

/** Count one real play start. Called by the player only. */
export function recordPlayStart(song: Song) {
  if (!song.audioUrl) return;
  const existing = statsStore.get().find((entry) => entry.song.id === song.id);
  upsertStat(song, {
    plays: (existing?.plays ?? 0) + 1,
    lastPlayedAt: new Date().toISOString(),
  });
}

/** Add actual seconds heard (player measures playback deltas). */
export function addListenedSeconds(song: Song, seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 3600) return;
  const existing = statsStore.get().find((entry) => entry.song.id === song.id);
  upsertStat(song, {
    listenedSeconds: (existing?.listenedSeconds ?? 0) + seconds,
  });
}

export function clearPlayStats() {
  statsStore.write([]);
}
