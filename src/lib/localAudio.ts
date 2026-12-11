// Imported audio files, stored as blobs in IndexedDB on this
// device. The Song record in localStorage only carries a
// `local-audio:<id>` marker; the real bytes never leave the
// browser and survive reloads without an account.
import type { Song } from "@/lib/ai/types";

const DB_NAME = "tunecraft-local-audio";
const STORE_NAME = "files";
const DB_VERSION = 1;
export const LOCAL_AUDIO_PREFIX = "local-audio:";
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
export const MAX_IMPORT_FILES = 20;

const objectUrls = new Map<string, string>();

export function localAudioIdForSong(song: Song): string | null {
  if (song.localAudioId) return song.localAudioId;
  if (song.audioUrl?.startsWith(LOCAL_AUDIO_PREFIX)) {
    return song.audioUrl.slice(LOCAL_AUDIO_PREFIX.length) || null;
  }
  return null;
}

export function isLocalImportedSong(song: Song): boolean {
  return localAudioIdForSong(song) !== null;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local audio storage."));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const request = action(tx.objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Local audio storage failed."));
      tx.onerror = () => reject(tx.error ?? new Error("Local audio storage failed."));
    });
  } finally {
    db.close();
  }
}

export async function saveLocalAudio(id: string, file: Blob): Promise<void> {
  await withStore("readwrite", (store) => store.put(file, id));
}

export async function getLocalAudioBlob(id: string): Promise<Blob | null> {
  try {
    const value = await withStore<unknown>("readonly", (store) => store.get(id));
    return value instanceof Blob ? value : null;
  } catch {
    return null;
  }
}

export async function deleteLocalAudio(id: string): Promise<void> {
  const url = objectUrls.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    objectUrls.delete(id);
  }
  try {
    await withStore("readwrite", (store) => store.delete(id));
  } catch {
    // The library row can still be removed if storage cleanup fails.
  }
}

/** Browser-playable object URL for an imported song, or null. */
export async function resolveLocalAudioUrl(song: Song): Promise<string | null> {
  const id = localAudioIdForSong(song);
  if (!id) return null;
  const cached = objectUrls.get(id);
  if (cached) return cached;
  const blob = await getLocalAudioBlob(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  objectUrls.set(id, url);
  return url;
}

const AUDIO_EXTENSIONS = new Set([
  "mp3", "wav", "m4a", "aac", "ogg", "oga", "opus", "flac", "webm",
]);

export function isSupportedAudioFile(file: File): boolean {
  if (file.type.startsWith("audio/")) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return AUDIO_EXTENSIONS.has(ext);
}

export function importedSongTitle(fileName: string): string {
  return (
    fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160) || "Imported song"
  );
}

/** Read duration from the file itself; null when the browser cannot. */
export function readAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    audio.preload = "metadata";
    audio.onloadedmetadata = () =>
      done(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null);
    audio.onerror = () => done(null);
    audio.src = url;
  });
}
