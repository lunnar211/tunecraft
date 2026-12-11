// Playlists stored in localStorage on this device.
// A playlist is a name + ordered song ids. Songs themselves
// stay in the library/session store; playlists only reference
// them, so deleting a song simply drops it from playback.
export type Playlist = {
  id: string;
  name: string;
  songIds: string[];
  createdAt: string;
};

const KEY = "tunecraft-playlists";
const listeners = new Set<() => void>();
let cache: Playlist[] | null = null;
const EMPTY: Playlist[] = [];

function read(): Playlist[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    cache = Array.isArray(parsed)
      ? parsed.filter(
          (item): item is Playlist =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as Playlist).id === "string" &&
            typeof (item as Playlist).name === "string" &&
            Array.isArray((item as Playlist).songIds),
        )
      : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Playlist[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full/blocked — playlists still work this session.
  }
  listeners.forEach((listener) => listener());
}

export function subscribePlaylists(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPlaylists(): Playlist[] {
  return typeof window === "undefined" ? EMPTY : read();
}

export function getServerPlaylists(): Playlist[] {
  return EMPTY;
}

export function createPlaylist(name: string): Playlist {
  const playlist: Playlist = {
    id: crypto.randomUUID(),
    name: name.trim() || "My playlist",
    songIds: [],
    createdAt: new Date().toISOString(),
  };
  write([playlist, ...read()]);
  return playlist;
}

export function renamePlaylist(id: string, name: string) {
  write(
    read().map((playlist) =>
      playlist.id === id ? { ...playlist, name: name.trim() || playlist.name } : playlist,
    ),
  );
}

export function deletePlaylist(id: string) {
  write(read().filter((playlist) => playlist.id !== id));
}

export function toggleSongInPlaylist(playlistId: string, songId: string) {
  write(
    read().map((playlist) => {
      if (playlist.id !== playlistId) return playlist;
      const has = playlist.songIds.includes(songId);
      return {
        ...playlist,
        songIds: has
          ? playlist.songIds.filter((id) => id !== songId)
          : [...playlist.songIds, songId],
      };
    }),
  );
}

export function addSongToPlaylist(playlistId: string, songId: string) {
  write(
    read().map((playlist) =>
      playlist.id === playlistId && !playlist.songIds.includes(songId)
        ? { ...playlist, songIds: [...playlist.songIds, songId] }
        : playlist,
    ),
  );
}

export function removeSongFromPlaylist(playlistId: string, songId: string) {
  write(
    read().map((playlist) =>
      playlist.id === playlistId
        ? { ...playlist, songIds: playlist.songIds.filter((id) => id !== songId) }
        : playlist,
    ),
  );
}

/** Move a song one step up (-1) or down (+1) inside a playlist. */
export function moveSongInPlaylist(
  playlistId: string,
  songId: string,
  direction: -1 | 1,
) {
  write(
    read().map((playlist) => {
      if (playlist.id !== playlistId) return playlist;
      const index = playlist.songIds.indexOf(songId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= playlist.songIds.length) {
        return playlist;
      }
      const songIds = [...playlist.songIds];
      [songIds[index], songIds[target]] = [songIds[target], songIds[index]];
      return { ...playlist, songIds };
    }),
  );
}

/** Create a playlist from imported song ids (playlist file import). */
export function importPlaylist(name: string, songIds: string[]): Playlist {
  const playlist: Playlist = {
    id: crypto.randomUUID(),
    name: name.trim() || "Imported playlist",
    songIds: [...new Set(songIds)],
    createdAt: new Date().toISOString(),
  };
  write([playlist, ...read()]);
  return playlist;
}

/**
 * Generated cover style for a playlist: a stable gradient picked
 * from the playlist id, plus initials. No fake artwork — the
 * cover is drawn from the name itself.
 */
const COVER_GRADIENTS = [
  "linear-gradient(135deg,#7c3aed,#ec4899)",
  "linear-gradient(135deg,#0ea5e9,#22c55e)",
  "linear-gradient(135deg,#f59e0b,#ef4444)",
  "linear-gradient(135deg,#6366f1,#06b6d4)",
  "linear-gradient(135deg,#db2777,#f97316)",
  "linear-gradient(135deg,#059669,#84cc16)",
  "linear-gradient(135deg,#9333ea,#3b82f6)",
  "linear-gradient(135deg,#e11d48,#7c3aed)",
];

export function playlistCover(playlist: Pick<Playlist, "id" | "name">): {
  background: string;
  initials: string;
} {
  let hash = 0;
  for (const char of playlist.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const words = playlist.name.trim().split(/\s+/).filter(Boolean);
  const initials = (words.slice(0, 2).map((word) => word[0]).join("") || "♪")
    .toUpperCase()
    .slice(0, 2);
  return {
    background: COVER_GRADIENTS[hash % COVER_GRADIENTS.length],
    initials,
  };
}
