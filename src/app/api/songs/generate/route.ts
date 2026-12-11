// POST /api/songs/generate — start a song generation job.
// Signed-in users get a row in Supabase (daily limit 5) and the
// job keeps running if they leave the page. Guests get a local
// song back (the browser saves it to localStorage) with no DB row.
// Never returns a fake audio URL: audioUrl is always null until
// the provider really finishes the song (see /api/songs/poll).
import {
  buildMusicPrompt,
  getMusicProvider,
  MUSIC_UNAVAILABLE_MESSAGE,
  MusicProviderError,
} from "@/lib/ai/music";
import { isMusicAvailable } from "@/lib/ai/config";
import type { Song, SongGenerationInput, SongVoice } from "@/lib/ai/types";
import {
  rowToSong,
  signedInCanGenerate,
  songInsertValues,
  songsGeneratedToday,
} from "@/lib/songs";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/** Thrown by the input parser for bad input (HTTP 400). */
class GenerationValidationError extends Error {}

const MAX_IDEA_LENGTH = 500;
const MAX_LYRICS_LENGTH = 20000;
const MAX_TITLE_LENGTH = 200;

/** Narrow an unknown value to a string, or return null. */
function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Narrow an unknown value to a string array (keeps only strings). */
function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** Check a request body against SongGenerationInput. */
function parseGenerationInput(body: unknown): SongGenerationInput {
  if (typeof body !== "object" || body === null) {
    throw new GenerationValidationError(
      "Please send a song idea or lyrics.",
    );
  }
  const record = body as Record<string, unknown>;
  const mode = record.mode;
  if (mode !== "simple" && mode !== "custom") {
    throw new GenerationValidationError('Mode must be "simple" or "custom".');
  }
  const idea = asString(record.idea)?.trim() ?? "";
  const lyrics = asString(record.lyrics)?.trim() ?? "";
  const language = asString(record.language)?.trim() ?? "";
  if (mode === "simple" && !idea) {
    throw new GenerationValidationError(
      "Please describe your song in one line.",
    );
  }
  if (mode === "custom" && !idea && !lyrics && !record.instrumental) {
    throw new GenerationValidationError(
      "Please write some lyrics or describe your song.",
    );
  }
  if (!language) {
    throw new GenerationValidationError("Please choose a language.");
  }
  if (idea.length > MAX_IDEA_LENGTH) {
    throw new GenerationValidationError(
      `Your song idea must be ${MAX_IDEA_LENGTH} characters or less.`,
    );
  }
  if (lyrics.length > MAX_LYRICS_LENGTH) {
    throw new GenerationValidationError(
      `Lyrics must be ${MAX_LYRICS_LENGTH} characters or less.`,
    );
  }
  const title = asString(record.title)?.trim() || undefined;
  if (title && title.length > MAX_TITLE_LENGTH) {
    throw new GenerationValidationError(
      `Title must be ${MAX_TITLE_LENGTH} characters or less.`,
    );
  }
  const durationSeconds = record.durationSeconds;
  if (
    durationSeconds !== undefined &&
    (typeof durationSeconds !== "number" ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds < 10 ||
      durationSeconds > 600)
  ) {
    throw new GenerationValidationError(
      "Duration must be between 10 and 600 seconds.",
    );
  }
  const tempo = record.tempo;
  if (
    tempo !== undefined &&
    (typeof tempo !== "number" ||
      !Number.isFinite(tempo) ||
      tempo < 30 ||
      tempo > 300)
  ) {
    throw new GenerationValidationError("Tempo must be between 30 and 300 bpm.");
  }
  if (
    record.twoVersions !== undefined &&
    typeof record.twoVersions !== "boolean"
  ) {
    throw new GenerationValidationError("twoVersions must be true or false.");
  }
  const voice = record.voice;
  if (
    voice !== undefined &&
    voice !== "male" &&
    voice !== "female"
  ) {
    throw new GenerationValidationError('Voice must be "male" or "female".');
  }
  const seed = record.seed;
  if (
    seed !== undefined &&
    (typeof seed !== "number" || !Number.isInteger(seed))
  ) {
    throw new GenerationValidationError("Seed must be a whole number.");
  }
  return {
    mode,
    idea,
    title,
    lyrics: lyrics || undefined,
    styleTags: asStringArray(record.styleTags),
    mood: asString(record.mood)?.trim() || undefined,
    language,
    voice: (voice as SongVoice | undefined) ?? undefined,
    tempo: typeof tempo === "number" ? tempo : undefined,
    songKey: asString(record.songKey)?.trim() || undefined,
    durationSeconds:
      typeof durationSeconds === "number" ? durationSeconds : undefined,
    instrumental: record.instrumental === true,
    twoVersions: record.twoVersions === true,
    seed: typeof seed === "number" ? seed : undefined,
  };
}

/** First non-empty line of the idea, for a fallback title. */
function titleFromIdea(idea: string): string {
  const firstLine = idea
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return "Untitled Song";
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
}

export async function POST(req: Request) {
  // Without DEAPI_API_KEY there is no provider to call. Answer
  // honestly BEFORE touching the database, so no failed rows
  // pile up in anyone's library.
  if (!isMusicAvailable()) {
    return Response.json(
      { error: "unavailable", message: MUSIC_UNAVAILABLE_MESSAGE },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = (await req.json()) as unknown;
  } catch {
    return Response.json(
      { error: "invalid", message: "Please send a valid JSON body." },
      { status: 400 },
    );
  }

  let input: SongGenerationInput;
  try {
    input = parseGenerationInput(body);
  } catch (err) {
    if (err instanceof GenerationValidationError) {
      return Response.json(
        { error: "invalid", message: err.message },
        { status: 400 },
      );
    }
    throw err;
  }

  const provider = getMusicProvider();

  // Who is calling? A signed-in user gets a DB row; a guest gets
  // a local song the browser saves on their own device.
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

  const title = input.title ?? titleFromIdea(input.idea);
  const prompt = buildMusicPrompt(input);
  const lyrics = input.mode === "custom" ? (input.lyrics ?? "") : "";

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
          title,
          prompt,
          lyrics,
          language: input.language,
          styleTags: input.styleTags ?? [],
          mood: input.mood ?? null,
          voice: input.voice ?? null,
          tempo: input.tempo ?? null,
          songKey: input.songKey ?? null,
          durationSeconds: input.durationSeconds ?? null,
          instrumental: input.instrumental ?? false,
          provider: provider.name,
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
      ({ taskId } = await provider.createTask(input));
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
    ({ taskId } = await provider.createTask(input));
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
    title,
    prompt,
    lyrics,
    language: input.language,
    styleTags: input.styleTags ?? [],
    mood: input.mood ?? null,
    voice: input.voice ?? null,
    tempo: input.tempo ?? null,
    songKey: input.songKey ?? null,
    durationSeconds: input.durationSeconds ?? null,
    instrumental: input.instrumental ?? false,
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
