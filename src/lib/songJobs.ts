// Shared server flow for starting a song job (Create, Voice,
// Remix). Signed-in users get a Supabase row (daily limit 5) and
// the job keeps running if they leave the page. Guests get a
// local song back (the browser saves it to localStorage).
// Never returns a fake audio URL: audioUrl is always null until
// the provider really finishes the song (see /api/songs/poll).
// Server only — never import from client components.
import {
  MUSIC_UNAVAILABLE_MESSAGE,
  MusicProviderError,
} from "@/lib/ai/music";
import type { Song, SongVoice } from "@/lib/ai/types";
import {
  rowToSong,
  signedInCanGenerate,
  songInsertValues,
  songsGeneratedToday,
} from "@/lib/songs";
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

/**
 * Start a job: enforce the signed-in daily limit, save the row
 * (or build the guest song), call the provider, and return the
 * queued song as a JSON Response. Provider failures return an
 * honest 503 and mark the row failed — no fake songs, ever.
 */
export async function startSongJob(
  fields: SongJobFields,
  createTask: () => Promise<{ taskId: string }>,
): Promise<Response> {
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
    // songsGeneratedToday takes a minimal client shape (the real
    // client's query builder is thenable, not a Promise), so pass
    // a thin adapter that resolves the count query itself.
    const todayCount = await songsGeneratedToday(
      {
        from: (table: string) => ({
          select: (
            columns: string,
            options?: { count?: "exact"; head?: boolean },
          ) => ({
            eq: (column: string, value: string) => ({
              gte: async (gteColumn: string, gteValue: string) => {
                const { count, error } = await supabase
                  .from(table)
                  .select(columns, options)
                  .eq(column, value)
                  .gte(gteColumn, gteValue);
                return { count, error };
              },
            }),
          }),
        }),
      },
      userId,
    );
    if (!signedInCanGenerate(todayCount)) {
      return Response.json(
        {
          error: "limit",
          message:
            "You've reached today's limit of 5 songs. Please try again tomorrow.",
        },
        { status: 429 },
      );
    }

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
          providerTaskId: null,
        }),
      )
      .select()
      .single();
    if (insertError || !inserted) {
      console.error("Song insert failed:", insertError?.message ?? "no row");
      return Response.json(
        {
          error: "db",
          message: "Could not save your song. Please try again.",
        },
        { status: 500 },
      );
    }
    const songRow = inserted;
    const songId = songRow.id as string;

    let taskId: string;
    try {
      ({ taskId } = await createTask());
    } catch (err) {
      // The job never started: mark the row failed with the honest
      // reason and tell the browser the service is unavailable.
      const message =
        err instanceof MusicProviderError
          ? err.message
          : MUSIC_UNAVAILABLE_MESSAGE;
      await supabase
        .from("songs")
        .update({ status: "failed", error: message })
        .eq("id", songId);
      return Response.json(
        { error: "service_unavailable", message },
        { status: 503 },
      );
    }

    const { data: updated, error: updateError } = await supabase
      .from("songs")
      .update({ provider_task_id: taskId })
      .eq("id", songId)
      .select()
      .single();
    if (updateError || !updated) {
      console.error("Song task id update failed:", updateError?.message);
      // The task exists at the provider, so return the queued song
      // with the task id even though the row update failed — the
      // browser can still poll with the task id.
      return Response.json(rowToSong({ ...songRow, provider_task_id: taskId }));
    }
    return Response.json(rowToSong(updated));
  }

  // --- guest (local) mode --------------------------------------------
  let taskId: string;
  try {
    ({ taskId } = await createTask());
  } catch (err) {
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
