// Server helpers for songs in Supabase (Phase 2).
// Maps database rows to the shared Song type and enforces the
// per-user daily generation limit. Server only — never import
// from client components.
import type { Song, SongStatus, SongVoice } from "@/lib/ai/types";
import { DAILY_LIMIT_SIGNED_IN } from "@/lib/ai/types";

/** A row of public.songs (see supabase/migrations/0001_init.sql + 0002_phase2.sql). */
export type SongRow = {
  id: string;
  owner_id: string;
  title: string;
  prompt: string | null;
  lyrics: string | null;
  language: string | null;
  status: string;
  audio_url: string | null;
  is_public: boolean;
  style_tags: string[] | null;
  mood: string | null;
  voice: string | null;
  tempo: number | null;
  song_key: string | null;
  duration_seconds: number | null;
  instrumental: boolean | null;
  provider: string | null;
  provider_task_id: string | null;
  audio_path: string | null;
  cover_url: string | null;
  lrc: string | null;
  error: string | null;
  is_favorite: boolean | null;
  created_at: string;
};

export function rowToSong(row: SongRow): Song {
  const status: SongStatus =
    row.status === "queued" ||
    row.status === "generating" ||
    row.status === "saving" ||
    row.status === "ready" ||
    row.status === "failed"
      ? row.status
      : "failed";
  return {
    id: row.id,
    title: row.title,
    prompt: row.prompt ?? "",
    lyrics: row.lyrics ?? "",
    language: row.language ?? "English",
    styleTags: row.style_tags ?? [],
    mood: row.mood,
    voice: (row.voice as SongVoice | null) ?? null,
    tempo: row.tempo,
    songKey: row.song_key,
    durationSeconds: row.duration_seconds,
    instrumental: row.instrumental ?? false,
    status,
    audioUrl: row.audio_url,
    audioPath: row.audio_path,
    coverUrl: row.cover_url,
    lrc: row.lrc,
    providerTaskId: row.provider_task_id,
    error: row.error,
    isFavorite: row.is_favorite ?? false,
    isPublic: row.is_public,
    createdAt: row.created_at,
    source: "db",
  };
}

/** Values to insert for a new song row (owner set by the caller). */
export function songInsertValues(input: {
  ownerId: string;
  title: string;
  prompt: string;
  lyrics: string;
  language: string;
  styleTags: string[];
  mood: string | null;
  voice: SongVoice | null;
  tempo: number | null;
  songKey: string | null;
  durationSeconds: number | null;
  instrumental: boolean;
  provider: string;
  providerTaskId: string | null;
}) {
  return {
    owner_id: input.ownerId,
    title: input.title,
    prompt: input.prompt,
    lyrics: input.lyrics,
    language: input.language,
    status: "queued",
    style_tags: input.styleTags,
    mood: input.mood,
    voice: input.voice,
    tempo: input.tempo,
    song_key: input.songKey,
    duration_seconds: input.durationSeconds,
    instrumental: input.instrumental,
    provider: input.provider,
    provider_task_id: input.providerTaskId,
  };
}

/**
 * How many songs this user generated today (UTC day). The caller
 * passes a Supabase client already scoped to the user.
 */
export async function songsGeneratedToday(
  supabase: {
    from: (table: string) => {
      select: (
        columns: string,
        options?: { count?: "exact"; head?: boolean },
      ) => {
        eq: (column: string, value: string) => {
          gte: (column: string, value: string) => Promise<{ count: number | null; error: unknown }>;
        };
      };
    };
  },
  ownerId: string,
): Promise<number> {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count, error } = await supabase
    .from("songs")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .gte("created_at", dayStart.toISOString());
  if (error) return 0;
  return count ?? 0;
}

export function signedInCanGenerate(todayCount: number): boolean {
  return todayCount < DAILY_LIMIT_SIGNED_IN;
}
