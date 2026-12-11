// Playlist file export/import — save a playlist (or Liked
// Songs) as a JSON file and bring it back on any device.
// The file embeds full song details so imported songs are
// playable without an account. Import validates everything and
// reports honest errors; nothing is trusted blindly.
import type { Song } from "@/lib/ai/types";
import { downloadTextFile } from "@/lib/downloads";
import { saveSessionSong } from "@/lib/sessionSongs";
import { addLikedSongs } from "@/lib/listening";
import { importPlaylist, type Playlist } from "@/lib/playlists";
import { isLocalImportedSong } from "@/lib/localAudio";

export type PlaylistFile = {
  app: "tunecraft";
  type: "playlist" | "liked-songs";
  version: 1;
  name: string;
  exportedAt: string;
  songs: Song[];
};

const MAX_SONGS = 500;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function safeName(name: string): string {
  return (
    name
      .trim()
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 60) || "playlist"
  );
}

export function exportPlaylistFile(name: string, songs: Song[], type: PlaylistFile["type"] = "playlist") {
  const file: PlaylistFile = {
    app: "tunecraft",
    type,
    version: 1,
    name,
    exportedAt: new Date().toISOString(),
    // Imported device files cannot travel inside a playlist file;
    // keep their details, but never export the local marker as a link.
    songs: songs.map((song) =>
      isLocalImportedSong(song)
        ? {
            ...song,
            audioUrl: null,
            localAudioId: null,
            error: "Imported device file was not included in this playlist file. Import the audio again on this device.",
          }
        : song,
    ),
  };
  downloadTextFile(
    `${safeName(name)}.tunecraft-playlist.json`,
    JSON.stringify(file, null, 2),
    "application/json",
  );
}

function cleanString(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function cleanNullableString(value: unknown, max: number): string | null {
  const text = cleanString(value, max).trim();
  return text ? text : null;
}

function cleanSong(value: unknown): Song | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const id = cleanString(raw.id, 200).trim();
  const title = cleanString(raw.title, 300).trim();
  if (!id || !title) return null;
  const audioUrl = cleanNullableString(raw.audioUrl, 4000);
  if (audioUrl && !/^https?:\/\//i.test(audioUrl) && !audioUrl.startsWith("/")) {
    return null;
  }
  const duration =
    typeof raw.durationSeconds === "number" &&
    Number.isFinite(raw.durationSeconds) &&
    raw.durationSeconds > 0
      ? Math.min(raw.durationSeconds, 3600)
      : null;
  const createdAt = cleanString(raw.createdAt, 64);
  return {
    id,
    title,
    prompt: cleanString(raw.prompt, 2000),
    lyrics: cleanString(raw.lyrics, 30000),
    language: cleanString(raw.language, 80) || "English",
    styleTags: Array.isArray(raw.styleTags)
      ? raw.styleTags
          .filter((tag): tag is string => typeof tag === "string")
          .map((tag) => tag.slice(0, 80))
          .slice(0, 20)
      : [],
    mood: cleanNullableString(raw.mood, 80),
    voice:
      raw.voice === "male" || raw.voice === "female" || raw.voice === "duet" || raw.voice === "choir"
        ? raw.voice
        : null,
    tempo:
      typeof raw.tempo === "number" && Number.isFinite(raw.tempo) ? raw.tempo : null,
    songKey: cleanNullableString(raw.songKey, 40),
    durationSeconds: duration,
    instrumental: raw.instrumental === true,
    status: audioUrl ? "ready" : "failed",
    audioUrl,
    audioPath: null,
    localAudioId: null,
    localFileName: null,
    localMimeType: null,
    coverUrl: (() => {
      const cover = cleanNullableString(raw.coverUrl, 4000);
      return cover && (/^https?:\/\//i.test(cover) || cover.startsWith("data:image/"))
        ? cover
        : null;
    })(),
    lrc: cleanNullableString(raw.lrc, 60000),
    providerTaskId: null,
    error: audioUrl ? null : "This imported song has no audio link.",
    isFavorite: raw.isFavorite === true,
    isPublic: false,
    createdAt: Number.isNaN(Date.parse(createdAt)) ? new Date().toISOString() : createdAt,
    source: "local",
  };
}

export type ImportResult =
  | { ok: true; message: string; playlist: Playlist | null }
  | { ok: false; message: string };

/** Parse + import a playlist file chosen by the user. */
export async function importPlaylistFile(file: File): Promise<ImportResult> {
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, message: "That file is too big (max 5 MB). Choose a TuneCraft playlist file." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    return { ok: false, message: "That file is not valid JSON. Choose a .tunecraft-playlist.json file exported from TuneCraft." };
  }
  if (typeof parsed !== "object" || parsed === null) {
    return { ok: false, message: "That file does not look like a TuneCraft playlist file." };
  }
  const data = parsed as Record<string, unknown>;
  if (data.app !== "tunecraft" || !Array.isArray(data.songs)) {
    return { ok: false, message: "That file does not look like a TuneCraft playlist file. Export one from a playlist first, then import it here." };
  }
  const songs = data.songs
    .slice(0, MAX_SONGS)
    .map(cleanSong)
    .filter((song): song is Song => song !== null);
  if (songs.length === 0) {
    return { ok: false, message: "No usable songs were found in that file." };
  }
  // Imported songs join the device library so they play everywhere.
  songs.forEach((song) => saveSessionSong(song));
  const name = cleanString(data.name, 120).trim() || "Imported playlist";
  if (data.type === "liked-songs") {
    addLikedSongs(songs);
    return {
      ok: true,
      playlist: null,
      message: `Imported ${songs.length} liked song${songs.length === 1 ? "" : "s"} into Liked Songs.`,
    };
  }
  const playlist = importPlaylist(name, songs.map((song) => song.id));
  return {
    ok: true,
    playlist,
    message: `Imported playlist "${playlist.name}" with ${songs.length} song${songs.length === 1 ? "" : "s"}.`,
  };
}
