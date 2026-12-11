// POST /api/songs/remix — remix or fix a part of an existing
// song on the free Hugging Face ACE-Step Space.
// JSON body: { audioUrl, mode: "cover" | "repaint",
//   startSeconds?, endSeconds?, title?, idea, lyrics?,
//   genres?, instruments?, mood?, language, voice?,
//   instrumental? }
// "cover" restyles the whole song (folk -> EDM, add vocals,
// instrumental version...). "repaint" regenerates only the
// start–end section. The result saves as a new song; the
// original is untouched. Poll via /api/songs/poll.
import {
  buildMusicPrompt,
  createRemixTask,
  MUSIC_UNAVAILABLE_MESSAGE,
  MusicProviderError,
} from "@/lib/ai/music";
import { hfToken } from "@/lib/ai/config";
import type { SongGenerationInput, SongVoice } from "@/lib/ai/types";
import { startSongJob } from "@/lib/songJobs";

export const maxDuration = 60;

const MAX_SOURCE_BYTES = 25 * 1024 * 1024; // 25 MB (WAV songs are big)
const VOICES: SongVoice[] = ["male", "female", "duet", "choir"];

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asTagArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 40);
}

/** Only fetch public https audio; never internal addresses. */
function isSafeAudioUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(host) ||
    host === "::1"
  ) {
    return null;
  }
  return url;
}

async function fetchSourceAudio(
  url: URL,
): Promise<{ bytes: ArrayBuffer; filename: string; mimeType: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let res: Response;
  try {
    // Follow redirects manually, re-validating every hop so a
    // public URL cannot bounce the server to an internal address.
    let current = url;
    for (let hop = 0; hop <= 3; hop++) {
      res = await fetch(current, { signal: controller.signal, redirect: "manual" });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        const next = location ? isSafeAudioUrl(new URL(location, current).toString()) : null;
        if (!next || hop === 3) {
          throw new MusicProviderError(
            400,
            "Could not download that song's audio. It may have expired — please generate it again.",
          );
        }
        current = next;
        continue;
      }
      break;
    }
  } catch (err) {
    if (err instanceof MusicProviderError) throw err;
    throw new MusicProviderError(
      400,
      "Could not download that song's audio. It may have expired — please generate it again.",
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res!.ok) {
    throw new MusicProviderError(
      400,
      "Could not download that song's audio. It may have expired — please generate it again.",
    );
  }
  const declared = Number(res!.headers.get("content-length") ?? 0);
  if (declared > MAX_SOURCE_BYTES) {
    throw new MusicProviderError(400, "That song's audio is too large to remix here.");
  }
  // Stream with a hard cap so a lying/missing content-length
  // cannot make the server buffer an unbounded body.
  const reader = res!.body?.getReader();
  if (!reader) {
    throw new MusicProviderError(400, "Could not download that song's audio.");
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_SOURCE_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new MusicProviderError(400, "That song's audio is too large to remix here.");
    }
    chunks.push(value);
  }
  if (total === 0) {
    throw new MusicProviderError(400, "That song's audio is too large to remix here.");
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const isWav = /\.wav(\?|$)/i.test(url.pathname + url.search);
  return {
    bytes: merged.buffer as ArrayBuffer,
    filename: isWav ? "song.wav" : "song.mp3",
    mimeType: isWav ? "audio/wav" : "audio/mpeg",
  };
}

export async function POST(req: Request) {
  if (!hfToken()) {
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
  if (typeof body !== "object" || body === null) {
    return Response.json(
      { error: "invalid", message: "Please send the song to remix." },
      { status: 400 },
    );
  }
  const record = body as Record<string, unknown>;
  const audioUrl = isSafeAudioUrl(asString(record.audioUrl));
  if (!audioUrl) {
    return Response.json(
      {
        error: "invalid",
        message: "That song has no remixable audio link.",
      },
      { status: 400 },
    );
  }
  const mode = record.mode === "repaint" ? "repaint" : "cover";
  const startSeconds =
    typeof record.startSeconds === "number" &&
    Number.isFinite(record.startSeconds)
      ? Math.max(0, record.startSeconds)
      : 0;
  const endSeconds =
    typeof record.endSeconds === "number" &&
    Number.isFinite(record.endSeconds) &&
    record.endSeconds > startSeconds
      ? record.endSeconds
      : -1;
  if (mode === "repaint" && endSeconds === -1) {
    return Response.json(
      {
        error: "invalid",
        message: "Please choose the start and end seconds of the part to fix.",
      },
      { status: 400 },
    );
  }

  const title = asString(record.title).slice(0, 200) || "Remixed Song";
  const idea =
    asString(record.idea).slice(0, 500) || "Remix this song in a new style";
  const lyrics = asString(record.lyrics).slice(0, 20000);
  const language = asString(record.language).slice(0, 60) || "Nepali";
  const mood = asString(record.mood).slice(0, 60);
  const voiceRaw = asString(record.voice);
  const voice = VOICES.includes(voiceRaw as SongVoice)
    ? (voiceRaw as SongVoice)
    : undefined;
  const genres = asTagArray(record.genres);
  const instruments = asTagArray(record.instruments);

  const input: SongGenerationInput = {
    mode: "custom",
    idea,
    title,
    lyrics: lyrics || undefined,
    genres,
    instruments,
    styleTags: [],
    mood: mood || undefined,
    language,
    voice,
    instrumental: record.instrumental === true,
  };

  let source;
  try {
    source = await fetchSourceAudio(audioUrl);
  } catch (err) {
    if (err instanceof MusicProviderError) {
      return Response.json(
        { error: "invalid", message: err.message },
        { status: err.status },
      );
    }
    throw err;
  }

  return startSongJob(
    {
      title,
      prompt: buildMusicPrompt(input),
      lyrics,
      language,
      styleTags: [...new Set([...genres, ...instruments])],
      mood: mood || null,
      voice: voice ?? null,
      tempo: null,
      songKey: null,
      durationSeconds: null,
      instrumental: input.instrumental ?? false,
      providerName: "huggingface",
    },
    () =>
      createRemixTask({
        audioBytes: source.bytes,
        filename: source.filename,
        mimeType: source.mimeType,
        input,
        mode,
        startSeconds,
        endSeconds,
      }),
  );
}
