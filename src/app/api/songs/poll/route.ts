// POST /api/songs/poll — check a generation job and, when it is
// ready, copy the audio into the user's own library.
// Body: { songId?: string, taskId?: string }.
// - songId: signed-in DB mode. The row must belong to the caller.
//   Ready audio is copied into the private "songs" Storage bucket
//   at <ownerId>/<songId>.mp3; if the bucket is missing or the copy
//   fails, the song still succeeds with the provider URL — a
//   storage problem must never fail a finished song.
// - taskId only: guest mode. Polls the provider and returns
//   { status, audioUrl?, error? } with no DB access.
import {
  getMusicProvider,
  MUSIC_UNAVAILABLE_MESSAGE,
  MusicProviderError,
  musicUnavailableMessage,
} from "@/lib/ai/music";
import { isMusicAvailable } from "@/lib/ai/config";
import { rowToSong } from "@/lib/songs";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const DOWNLOAD_TIMEOUT_MS = 30_000;

/** Narrow an unknown value to a string, or return null. */
function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = (await req.json()) as unknown;
  } catch {
    return Response.json(
      { error: "invalid", message: "Please send a valid JSON body." },
      { status: 400 },
    );
  }
  if (typeof body !== "object" || body === null) {
    return Response.json(
      { error: "invalid", message: "Please send a songId or a taskId." },
      { status: 400 },
    );
  }
  const record = body as Record<string, unknown>;
  const songId = asString(record.songId)?.trim() || null;
  const taskId = asString(record.taskId)?.trim() || null;
  if (!songId && !taskId) {
    return Response.json(
      { error: "invalid", message: "Please send a songId or a taskId." },
      { status: 400 },
    );
  }

  // Without HF_TOKEN or DEAPI_API_KEY no job can be running. Answer honestly
  // before touching the database.
  if (!isMusicAvailable()) {
    return Response.json(
      { error: "unavailable", message: MUSIC_UNAVAILABLE_MESSAGE },
      { status: 503 },
    );
  }
  const provider = getMusicProvider();

  // --- guest mode: poll by task id only, no DB access -----------------
  if (!songId) {
    try {
      const result = await provider.pollTask(taskId as string);
      return Response.json(result);
    } catch (err) {
      return providerErrorResponse(err);
    }
  }

  // --- signed-in DB mode ----------------------------------------------
  const supabase = await createClient();
  if (!supabase) {
    return Response.json(
      { error: "auth", message: "Please sign in to check a saved song." },
      { status: 401 },
    );
  }
  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    userId = null;
  }
  if (!userId) {
    return Response.json(
      { error: "auth", message: "Please sign in to check a saved song." },
      { status: 401 },
    );
  }

  const { data: row, error: loadError } = await supabase
    .from("songs")
    .select("*")
    .eq("id", songId)
    .eq("owner_id", userId)
    .single();
  if (loadError || !row) {
    return Response.json(
      { error: "not_found", message: "That song was not found." },
      { status: 404 },
    );
  }
  const song = rowToSong(row);

  // Already finished, or never started at the provider: nothing to poll.
  if (song.status === "ready" || song.status === "failed") {
    return Response.json(song);
  }
  if (!song.providerTaskId) {
    return Response.json(song);
  }

  let result: Awaited<ReturnType<typeof provider.pollTask>>;
  try {
    result = await provider.pollTask(song.providerTaskId);
  } catch (err) {
    // A 402 (credit finished) will never finish: mark it failed
    // honestly. Any other poll error is transient — leave the row
    // queued and let the browser try again.
    if (err instanceof MusicProviderError && err.status === 402) {
      const message = musicUnavailableMessage();
      await supabase
        .from("songs")
        .update({ status: "failed", error: message })
        .eq("id", songId);
      return Response.json({ ...song, status: "failed" as const, error: message });
    }
    return providerErrorResponse(err);
  }

  if (result.status === "queued") {
    return Response.json(song);
  }

  if (result.status === "failed") {
    const message =
      result.error ?? "The music service could not finish this song.";
    await supabase
      .from("songs")
      .update({ status: "failed", error: message })
      .eq("id", songId);
    return Response.json({
      ...song,
      status: "failed" as const,
      error: message,
      retryable: result.retryable === true,
    });
  }

  // Ready: download the audio and copy it into the user's library.
  const audioUrl = result.audioUrl as string;
  await supabase
    .from("songs")
    .update({ status: "saving" })
    .eq("id", songId);

  let audioPath: string | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
    try {
      const res = await fetch(audioUrl, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Audio download failed (${res.status}).`);
      }
      const bytes = await res.arrayBuffer();
      // Keep the real format: the free HF engine returns WAV,
      // deAPI returns MP3. Never mislabel one as the other.
      const isWav = /\.wav(\?|$)/i.test(audioUrl);
      const storagePath = `${userId}/${songId}.${isWav ? "wav" : "mp3"}`;
      const { error: uploadError } = await supabase.storage
        .from("songs")
        .upload(storagePath, bytes, {
          contentType: isWav ? "audio/wav" : "audio/mpeg",
          upsert: false,
        });
      if (uploadError) {
        throw new Error(uploadError.message);
      }
      audioPath = storagePath;
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    // Storage is a bonus, not the song: log it and keep going
    // with the provider URL. Never fail a finished song because
    // the bucket is missing.
    console.error(
      "Song storage copy failed (keeping provider URL):",
      err instanceof Error ? err.message : "unknown error",
    );
    audioPath = null;
  }

  const { data: updated, error: updateError } = await supabase
    .from("songs")
    .update({
      status: "ready",
      audio_url: audioUrl,
      audio_path: audioPath,
    })
    .eq("id", songId)
    .select()
    .single();
  if (updateError || !updated) {
    console.error("Song ready update failed:", updateError?.message);
    return Response.json({
      ...song,
      status: "ready" as const,
      audioUrl,
      audioPath,
    });
  }
  return Response.json(rowToSong(updated));
}

/** Turn a thrown provider error into a 503 response. */
function providerErrorResponse(err: unknown): Response {
  if (err instanceof MusicProviderError) {
    return Response.json(
      { error: "service_unavailable", message: err.message },
      { status: 503 },
    );
  }
  return Response.json(
    {
      error: "service_unavailable",
      message: musicUnavailableMessage(),
    },
    { status: 503 },
  );
}
