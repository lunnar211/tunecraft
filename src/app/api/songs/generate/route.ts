// POST /api/songs/generate — start a song generation job.
// Engine order: free Hugging Face ACE-Step Spaces (HF_TOKEN),
// then deAPI (DEAPI_API_KEY) as fallback. No daily song limit.
// Signed-in users get a row in Supabase; guests get a local song the
// browser saves on their device. Never returns a fake audio
// URL: audioUrl is always null until the provider really
// finishes the song (see /api/songs/poll).
import {
  buildMusicPrompt,
  getMusicProvider,
  MUSIC_UNAVAILABLE_MESSAGE,
} from "@/lib/ai/music";
import { isMusicAvailable } from "@/lib/ai/config";
import type { SongGenerationInput, SongVoice } from "@/lib/ai/types";
import { startSongJob } from "@/lib/songJobs";

export const maxDuration = 60;

/** Thrown by the input parser for bad input (HTTP 400). */
class GenerationValidationError extends Error {}

const MAX_IDEA_LENGTH = 500;
const MAX_LYRICS_LENGTH = 20000;
const MAX_TITLE_LENGTH = 200;
const MAX_TAGS = 40;
const MAX_TAG_LENGTH = 60;

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** String array with count/length caps, for tags/genres/instruments. */
function asTagArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, MAX_TAG_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_TAGS);
}

const VOICES: SongVoice[] = ["male", "female", "duet", "choir"];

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
      `Your song idea is a little long (max ${MAX_IDEA_LENGTH} characters). If these are full lyrics, paste them in the lyrics box in Custom mode instead — we will sing them.`,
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
    (typeof voice !== "string" || !VOICES.includes(voice as SongVoice))
  ) {
    throw new GenerationValidationError(
      'Voice must be "male", "female", "duet" or "choir".',
    );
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
    styleTags: asTagArray(record.styleTags),
    genres: asTagArray(record.genres),
    instruments: asTagArray(record.instruments),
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
  // Without HF_TOKEN or DEAPI_API_KEY there is no provider to
  // call. Answer honestly BEFORE touching the database, so no
  // failed rows pile up in anyone's library.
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
  const title = input.title ?? titleFromIdea(input.idea);
  const prompt = buildMusicPrompt(input);
  const lyrics = input.mode === "custom" ? (input.lyrics ?? "") : "";
  // Genres + instruments are stored with the style tags so the
  // library and recommendations can learn what the user likes.
  const styleTags = [
    ...new Set([
      ...(input.genres ?? []),
      ...(input.instruments ?? []),
      ...(input.styleTags ?? []),
    ]),
  ];

  return startSongJob(
    {
      title,
      prompt,
      lyrics,
      language: input.language,
      styleTags,
      mood: input.mood ?? null,
      voice: input.voice ?? null,
      tempo: input.tempo ?? null,
      songKey: input.songKey ?? null,
      durationSeconds: input.durationSeconds ?? null,
      instrumental: input.instrumental ?? false,
      providerName: provider.name,
    },
    () => provider.createTask(input),
  );
}
