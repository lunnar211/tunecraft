// Session songs, stored in localStorage on this device.
// Used when the user is not signed in (or Supabase is not set
// up yet): generation still works end to end, but the song lives
// only here until they sign in. Same tiny-store pattern as
// savedIdeas — read with useSyncExternalStore, no effect sync.
import type { Song } from "@/lib/ai/types";
import { DAILY_LIMIT_GUEST } from "@/lib/ai/types";

const STORAGE_KEY = "tunecraft-session-songs";

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeSessionSongs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSessionSongs(): Song[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Song[]) : [];
  } catch {
    return [];
  }
}

/** Server snapshot: no session songs during prerender. */
export function getServerSessionSongs(): Song[] {
  return [];
}

export function saveSessionSong(song: Song): void {
  const next = [song, ...getSessionSongs().filter((s) => s.id !== song.id)];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or unavailable — the song stays on screen.
  }
  emit();
}

export function updateSessionSong(id: string, patch: Partial<Song>): void {
  const next = getSessionSongs().map((s) => (s.id === id ? { ...s, ...patch } : s));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
  emit();
}

export function deleteSessionSong(id: string): void {
  const next = getSessionSongs().filter((s) => s.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
  emit();
}

/** How many songs this device generated today (guest daily limit). */
export function guestSongsToday(): number {
  const today = new Date().toISOString().slice(0, 10);
  return getSessionSongs().filter((s) => s.createdAt.slice(0, 10) === today).length;
}

export function guestCanGenerate(): boolean {
  return guestSongsToday() < DAILY_LIMIT_GUEST;
}
