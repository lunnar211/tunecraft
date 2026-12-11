// Shared server flow for starting a song job (Create, Voice,
// Remix). Signed-in users get a Supabase row and the job keeps
// running if they leave the page. Guests get a local song back
// (the browser saves it to localStorage).
// There is NO daily song limit. When every free engine is busy
// the response is { error: "busy", retryable: true } and the
// browser keeps the song in line, retrying automatically.
// Never returns a fake audio URL: audioUrl is always null until
// the provider really finishes the song (see /api/songs/poll).
// Server only — never import from client components.
import {
  MUSIC_BUSY_MESSAGE,
  MUSIC_UNAVAILABLE_MESSAGE,
  MusicProviderError,
} from "@/lib/ai/music";
import type { Song, SongVoice } from "@/lib/ai/types";
import { rowToSong, songInsertValues } from "@/lib/songs";
import { createClient } from "@/lib/supabase/server";

export type SongJobFields = {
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
  providerName: string;
};

/** Busy/unavailable JSON the browser understands. */
function providerFailureResponse(err: unknown): Response {
  if (err instanceof MusicProviderError && err.retryable) {
    return Response.json(
      { error: "busy", retryable: true, message: MUSIC_BUSY_MESSAGE },
      { status: 503 },
    );
  }
  return Response.json(
    {
      error: "service_unavailable",
      message:
        err instanceof MusicProviderError
          ? err.message
          : MUSIC_UNAVAILABLE_MESSAGE,
    },
    { status: 503 },
  );
}

/**
 * Start a job: call the provider first (so a busy retry never
 * creates duplicate rows), then save the row for signed-in users
 * or build the guest song. Provider failures return an honest
 * busy/unavailable response — no fake songs, ever.
 */
export async function startSongJob(
  fields: SongJobFields,
  createTask: () => Promise<{ taskId: string }>,
): Promise<Response> {
  let taskId: string;
  try {
    ({ taskId } = await createTask());
  } catch (err) {
    return providerFailureResponse(err);
  }

  const supabase = await createClient();
  let userId: string | null = null;
  if (supabase) {
    try {
      const { data } = await supabase.auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }
  }

  // --- signed-in (DB) mode -------------------------------------------
  if (supabase && userId) {
    const { data: inserted, error: insertError } = await supabase
      .from("songs")
      .insert(
        songInsertValues({
          ownerId: userId,
          title: fields.title,
          prompt: fields.prompt,
          lyrics: fields.lyrics,
          language: fields.language,
          styleTags: fields.styleTags,
          mood: fields.mood,
          voice: fields.voice,
          tempo: fields.tempo,
          songKey: fields.songKey,
          durationSeconds: fields.durationSeconds,
          instrumental: fields.instrumental,
          provider: fields.providerName,
          providerTaskId: taskId,
        }),
      )
      .select()
      .single();
    if (!insertError && inserted) {
      return Response.json(rowToSong(inserted));
    }
    // The task exists at the provider; a DB problem must not lose
    // the song. Fall through to a local song the browser can poll
    // by task id.
    console.error("Song insert failed:", insertError?.message ?? "no row");
  }

  // --- guest (local) mode --------------------------------------------
  const localSong: Song = {
    id: crypto.randomUUID(),
    title: fields.title,
    prompt: fields.prompt,
    lyrics: fields.lyrics,
    language: fields.language,
    styleTags: fields.styleTags,
    mood: fields.mood,
    voice: fields.voice,
    tempo: fields.tempo,
    songKey: fields.songKey,
    durationSeconds: fields.durationSeconds,
    instrumental: fields.instrumental,
    status: "queued",
    audioUrl: null,
    audioPath: null,
    coverUrl: null,
    lrc: null,
    providerTaskId: taskId,
    error: null,
    isFavorite: false,
    isPublic: false,
    createdAt: new Date().toISOString(),
    source: "local",
  };
  return Response.json(localSong);
}
