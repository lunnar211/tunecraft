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
