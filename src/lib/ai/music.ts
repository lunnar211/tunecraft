// TuneCraft music generation providers.
//
// Two real engines, tried in this order:
// 1. Hugging Face ACE-Step Space (free, ZeroGPU) when HF_TOKEN
//    is set. Proven working 11 Dec 2026: a 60s Nepali folk song
//    finished in ~18s. Gradio API:
//      POST {space}/gradio_api/call/compose  -> { event_id }
//      GET  {space}/gradio_api/call/compose/<event_id> -> SSE
//      events: heartbeat / complete (data: [file, metadata]) /
//      error. Audio comes back as a WAV file URL.
//    The same Space offers /cover (sing your own audio, get a
//    produced song), /repaint (fix a section) and /edit.
// 2. deAPI (ACE-Step) when DEAPI_API_KEY is set, as a fallback.
//    Its free credit is card-locked, so it may answer with a
//    credit error; that is reported honestly.
//
// Keys stay server-side only (env vars, never logged, never sent
// to the browser). Without any key the routes answer honestly
// (503) and the idea is saved — never faked.
//
// taskId encodes the provider: "hf:compose:<event_id>",
// "hf:cover:<event_id>", "hf:repaint:<event_id>",
// "hf:edit:<event_id>", "deapi:<id>". Bare ids from before this
// change are treated as deAPI ids.
import { deapiApiKey, deapiModel, hfSpaceUrl, hfToken } from "./config";
import { languageCode } from "@/lib/catalog";
import type { SongGenerationInput } from "./types";

/** The one honest message shown when no engine is configured. */
export const MUSIC_UNAVAILABLE_MESSAGE =
  "Song generation is not switched on yet — the owner needs to add " +
  "HF_TOKEN (free Hugging Face token) in Vercel. Your idea is saved " +
  "here for when it is switched on.";

/** Thrown when the music provider cannot generate a song. */
export class MusicProviderError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "MusicProviderError";
    this.status = status;
  }
}

/** Plain-English text when generation cannot start. */
export function musicUnavailableMessage(): string {
  return MUSIC_UNAVAILABLE_MESSAGE;
}

export type PollResult = {
  status: "queued" | "ready" | "failed";
  audioUrl?: string;
  error?: string;
};

export interface MusicProvider {
  name: string;
  createTask(input: SongGenerationInput): Promise<{ taskId: string }>;
  pollTask(taskId: string): Promise<PollResult>;
}

const VOICE_TEXT: Record<string, string> = {
  female: "female vocal",
  male: "male vocal",
  duet: "duet vocals, female and male singers taking turns",
  choir: "choir group vocals",
};

/**
 * The caption sent to the generator. Genres, instruments, mood
 * and voice the user picked are all included, so their choices
 * really shape the song.
 */
export function buildMusicPrompt(input: SongGenerationInput): string {
  const parts: string[] = [];
  const idea = input.idea.trim();
  if (idea) parts.push(idea);
  for (const genre of input.genres ?? []) {
    if (genre.trim()) parts.push(`${genre.trim()} style`);
  }
  for (const tag of input.styleTags ?? []) {
    const trimmed = tag.trim();
    // Genres/instruments are also merged into styleTags for
    // storage; skip duplicates already added above.
    if (
      trimmed &&
      !(input.genres ?? []).includes(trimmed) &&
      !(input.instruments ?? []).includes(trimmed)
    ) {
      parts.push(trimmed);
    }
  }
  if (input.instruments?.length) {
    parts.push(`with ${input.instruments.join(", ")}`);
  }
  if (input.mood?.trim()) parts.push(`${input.mood.trim().toLowerCase()} mood`);
  if (input.instrumental) {
    parts.push("instrumental, no vocals");
  } else if (input.voice && VOICE_TEXT[input.voice]) {
    parts.push(VOICE_TEXT[input.voice]);
  }
  const joined = parts.join(", ");
  return joined || "A song";
}

/** Lyrics sent to the provider; never empty for vocal songs. */
function providerLyrics(input: SongGenerationInput): string {
  if (input.instrumental) return "[Instrumental]";
  const lyrics = input.lyrics?.trim();
  if (lyrics) return lyrics;
  const idea = input.idea.trim() || "Sing a song";
  return `[Verse]\n${idea}\n\n[Chorus]\n${idea}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

// ---------------------------------------------------------------------
// Hugging Face ACE-Step Space (free engine)
// ---------------------------------------------------------------------

const HF_POLL_TIMEOUT_MS = 45_000;

type HfEndpoint = "compose" | "cover" | "repaint" | "edit";

function hfHeaders(json = true): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${hfToken()}`,
  };
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}

/** Honest message for a failed HF submit, by HTTP status. */
function hfSubmitError(status: number): MusicProviderError {
  if (status === 401 || status === 403) {
    return new MusicProviderError(
      503,
      "The free music service rejected the owner's Hugging Face token. " +
        "The owner needs to check HF_TOKEN in Vercel.",
    );
  }
  if (status === 429) {
    return new MusicProviderError(
      429,
      "The free music service has reached its limit for now. " +
        "Please try again later — free songs refill every day.",
    );
  }
  return new MusicProviderError(
    503,
    "The free music service could not start this song. Please try again in a minute.",
  );
}

/** Submit a Gradio job to the Space; returns the event id. */
async function hfSubmit(
  endpoint: HfEndpoint,
  data: unknown[],
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${hfSpaceUrl()}/gradio_api/call/${endpoint}`, {
      method: "POST",
      headers: hfHeaders(),
      body: JSON.stringify({ data }),
    });
  } catch {
    throw new MusicProviderError(
      503,
      "Could not reach the free music service. Please try again in a minute.",
    );
  }
  if (!res.ok) throw hfSubmitError(res.status);
  const body = asRecord(await res.json().catch(() => null));
  const eventId = typeof body.event_id === "string" ? body.event_id : "";
  if (!eventId) {
    throw new MusicProviderError(
      503,
      "The free music service did not return a job id. Please try again.",
    );
  }
  return eventId;
}

/**
 * Upload an audio file to the Space so /cover, /repaint and
 * /edit can use it. Returns the Gradio file reference object.
 */
export async function hfUploadAudio(
  bytes: ArrayBuffer,
  filename: string,
  mimeType: string,
): Promise<{ path: string; meta: { _type: "gradio.FileData" } }> {
  const form = new FormData();
  form.append("files", new Blob([bytes], { type: mimeType }), filename);
  let res: Response;
  try {
    res = await fetch(`${hfSpaceUrl()}/gradio_api/upload`, {
      method: "POST",
      headers: hfHeaders(false),
      body: form,
    });
  } catch {
    throw new MusicProviderError(
      503,
      "Could not reach the free music service to upload your audio. Please try again.",
    );
  }
  if (!res.ok) throw hfSubmitError(res.status);
  const body: unknown = await res.json().catch(() => null);
  const first = Array.isArray(body) ? body[0] : null;
  const path =
    typeof first === "string"
      ? first
      : typeof asRecord(first).path === "string"
        ? (asRecord(first).path as string)
        : "";
  if (!path) {
    throw new MusicProviderError(
      503,
      "The free music service did not accept the audio upload. Please try again.",
    );
  }
  return { path, meta: { _type: "gradio.FileData" } };
}

/**
 * Poll a Space job by reading its SSE stream for up to ~45s.
 * complete -> ready with the audio URL; error -> failed with an
 * honest message; still running when we stop listening -> queued
 * (the job keeps going on the Space; the browser polls again).
 */
async function hfPoll(
  endpoint: HfEndpoint,
  eventId: string,
): Promise<PollResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HF_POLL_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(
      `${hfSpaceUrl()}/gradio_api/call/${endpoint}/${encodeURIComponent(eventId)}`,
      { headers: hfHeaders(false), signal: controller.signal },
    );
  } catch {
    clearTimeout(timer);
    // Network blip before the stream opened: treat as queued so
    // the browser simply polls again instead of failing the song.
    return { status: "queued" };
  }
  if (!res.ok || !res.body) {
    clearTimeout(timer);
    if (res.status === 404) {
      return {
        status: "failed",
        error:
          "This song job is no longer on the free music service. Please generate it again.",
      };
    }
    return { status: "queued" };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
        if (line.startsWith("event:")) {
          event = line.slice("event:".length).trim();
        } else if (line.startsWith("data:")) {
          const payload = line.slice("data:".length).trim();
          if (event === "complete") {
            const audioUrl = audioUrlFromComplete(payload);
            if (audioUrl) return { status: "ready", audioUrl };
            return {
              status: "failed",
              error: "The song finished but no audio file came back. Please try again.",
            };
          }
          if (event === "error") {
            return {
              status: "failed",
              error:
                "The free music service could not finish this song. " +
                "Its free daily limit may be reached — please try again later.",
            };
          }
        }
      }
    }
  } catch {
    // Our own abort (timeout) or a dropped stream: the job may
    // still finish on the Space, so report queued, not failed.
    return { status: "queued" };
  } finally {
    clearTimeout(timer);
    try {
      await reader.cancel();
    } catch {
      // Stream already closed.
    }
  }
  return { status: "queued" };
}

/** Pull the audio file URL out of a Gradio "complete" payload. */
function audioUrlFromComplete(payload: string): string {
  try {
    const data: unknown = JSON.parse(payload);
    if (!Array.isArray(data)) return "";
    for (const item of data) {
      const record = asRecord(item);
      if (typeof record.url === "string" && record.url) return record.url;
      if (typeof record.path === "string" && record.path) {
        return `${hfSpaceUrl()}/gradio_api/file=${record.path}`;
      }
    }
  } catch {
    // Not JSON — no URL to return.
  }
  return "";
}

/** Free Hugging Face ACE-Step adapter. */
export class HfSpaceMusic implements MusicProvider {
  name = "huggingface";

  async createTask(input: SongGenerationInput): Promise<{ taskId: string }> {
    const caption = buildMusicPrompt(input).slice(0, 500);
    const eventId = await hfSubmit("compose", [
      caption,
      providerLyrics(input),
      input.instrumental ?? false,
      clamp(input.durationSeconds ?? 60, 10, 300),
      input.tempo ? clamp(Math.round(input.tempo), 30, 300) : 0,
      input.songKey?.trim() ? `${input.songKey.trim()} major` : "",
      "",
      languageCode(input.language),
      "xl-turbo",
      8,
      3.0,
      input.seed ?? -1,
      true,
      0.85,
      2.0,
      0.9,
    ]);
    return { taskId: `hf:compose:${eventId}` };
  }

  async pollTask(taskId: string): Promise<PollResult> {
    const { endpoint, eventId } = parseHfTaskId(taskId);
    return hfPoll(endpoint, eventId);
  }
}

function parseHfTaskId(taskId: string): {
  endpoint: HfEndpoint;
  eventId: string;
} {
  const parts = taskId.split(":");
  const endpoint = parts[1] as HfEndpoint | undefined;
  const eventId = parts.slice(2).join(":");
  return {
    endpoint:
      endpoint === "cover" ||
      endpoint === "repaint" ||
      endpoint === "edit" ||
      endpoint === "compose"
        ? endpoint
        : "compose",
    eventId,
  };
}

/**
 * "Sing it, AI makes the song": upload the user's own singing
 * and ask the Space to cover it as a full produced song in the
 * chosen style. This is a re-performance in the chosen style,
 * not exact voice cloning.
 */
export async function createVoiceCoverTask(args: {
  audioBytes: ArrayBuffer;
  filename: string;
  mimeType: string;
  input: SongGenerationInput;
  coverStrength?: number;
}): Promise<{ taskId: string }> {
  if (!hfToken()) {
    throw new MusicProviderError(503, MUSIC_UNAVAILABLE_MESSAGE);
  }
  const file = await hfUploadAudio(args.audioBytes, args.filename, args.mimeType);
  const { input } = args;
  const eventId = await hfSubmit("cover", [
    file,
    buildMusicPrompt(input).slice(0, 500),
    providerLyrics(input),
    clamp(args.coverStrength ?? 0.7, 0, 1),
    input.tempo ? clamp(Math.round(input.tempo), 30, 300) : 0,
    input.songKey?.trim() ? `${input.songKey.trim()} major` : "",
    "",
    languageCode(input.language),
    "xl-turbo",
    8,
    3.0,
    input.seed ?? -1,
    0.2,
    false,
  ]);
  return { taskId: `hf:cover:${eventId}` };
}

/**
 * Remix / fix a section of an existing song on the Space.
 * mode "cover" restyles the whole song; "repaint" regenerates
 * only the start–end section with the new caption/lyrics.
 */
export async function createRemixTask(args: {
  audioBytes: ArrayBuffer;
  filename: string;
  mimeType: string;
  input: SongGenerationInput;
  mode: "cover" | "repaint";
  startSeconds?: number;
  endSeconds?: number;
}): Promise<{ taskId: string }> {
  if (!hfToken()) {
    throw new MusicProviderError(503, MUSIC_UNAVAILABLE_MESSAGE);
  }
  const file = await hfUploadAudio(args.audioBytes, args.filename, args.mimeType);
  const { input } = args;
  const caption = buildMusicPrompt(input).slice(0, 500);
  const lyrics = providerLyrics(input);
  if (args.mode === "repaint") {
    const eventId = await hfSubmit("repaint", [
      file,
      Math.max(0, args.startSeconds ?? 0),
      Math.max(0, args.endSeconds ?? -1),
      caption,
      lyrics,
      input.tempo ? clamp(Math.round(input.tempo), 30, 300) : 0,
      input.songKey?.trim() ? `${input.songKey.trim()} major` : "",
      "",
      languageCode(input.language),
      "xl-turbo",
      8,
      3.0,
      input.seed ?? -1,
    ]);
    return { taskId: `hf:repaint:${eventId}` };
  }
  const eventId = await hfSubmit("cover", [
    file,
    caption,
    lyrics,
    0.7,
    input.tempo ? clamp(Math.round(input.tempo), 30, 300) : 0,
    input.songKey?.trim() ? `${input.songKey.trim()} major` : "",
    "",
    languageCode(input.language),
    "xl-turbo",
    8,
    3.0,
    input.seed ?? -1,
    0.2,
    false,
  ]);
  return { taskId: `hf:cover:${eventId}` };
}

// ---------------------------------------------------------------------
// deAPI adapter (fallback)
// ---------------------------------------------------------------------

const DEAPI_BASE = "https://api.deapi.ai/api/v2";

/** deAPI adapter: ACE-Step text-to-music, async job + polling. */
export class DeApiMusic implements MusicProvider {
  name = "deapi";

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${deapiApiKey()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    };
  }

  async createTask(input: SongGenerationInput): Promise<{ taskId: string }> {
    const model = deapiModel();
    const isTurbo = model.includes("Turbo");
    const caption = buildMusicPrompt(input).slice(0, 300);
    const body: Record<string, unknown> = {
      model,
      caption,
      lyrics: providerLyrics(input),
      duration: clamp(input.durationSeconds ?? 60, isTurbo ? 10 : 30, 300),
      inference_steps: isTurbo ? 8 : 50,
      guidance_scale: isTurbo ? 1 : 7,
      seed: input.seed ?? -1,
      format: "mp3",
      vocal_language: languageCode(input.language),
    };
    if (input.tempo) body.bpm = clamp(Math.round(input.tempo), 50, 200);
    if (input.songKey?.trim()) body.keyscale = input.songKey.trim();

    let res: Response;
    try {
      res = await fetch(`${DEAPI_BASE}/audio/music`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(body),
      });
    } catch {
      throw new MusicProviderError(
        503,
        "Could not reach the music service. Please try again in a minute.",
      );
    }
    const data = asRecord(await res.json().catch(() => null));
    if (!res.ok) {
      // deAPI answers 422 + code "insufficient_balance" when the
      // account has no spendable credit (e.g. the $5 signup bonus
      // is still locked behind card verification).
      const noCredit =
        res.status === 402 ||
        (res.status === 422 && data.code === "insufficient_balance");
      const message =
        res.status === 401 || res.status === 403
          ? "The music API key was rejected. The owner needs to check it in Vercel."
          : noCredit
            ? "The music service credit is not available yet. The owner needs to unlock or top up the deAPI balance."
            : "The music service could not start this song. Please try again.";
      throw new MusicProviderError(noCredit ? 402 : 503, message);
    }
    const inner = asRecord(data.data);
    const taskId =
      (typeof inner.request_id === "string" && inner.request_id) ||
      (typeof data.request_id === "string" && data.request_id) ||
      "";
    if (!taskId) {
      throw new MusicProviderError(
        503,
        "The music service did not return a job id. Please try again.",
      );
    }
    return { taskId: `deapi:${taskId}` };
  }

  async pollTask(taskId: string): Promise<PollResult> {
    const bareId = taskId.startsWith("deapi:")
      ? taskId.slice("deapi:".length)
      : taskId;
    let res: Response;
    try {
      res = await fetch(
        `${DEAPI_BASE}/jobs/${encodeURIComponent(bareId)}`,
        { headers: this.headers() },
      );
    } catch {
      throw new MusicProviderError(
        503,
        "Could not reach the music service. Please try again in a minute.",
      );
    }
    const data = asRecord(await res.json().catch(() => null));
    if (!res.ok) {
      throw new MusicProviderError(
        503,
        "The music service could not report this song yet. Please try again.",
      );
    }
    const inner = asRecord(data.data);
    const status = typeof inner.status === "string" ? inner.status : "";
    if (status === "done") {
      const audioUrl =
        typeof inner.result_url === "string" ? inner.result_url : "";
      if (!audioUrl) {
        return { status: "failed", error: "The song finished but no audio file came back." };
      }
      return { status: "ready", audioUrl };
    }
    if (status === "error" || status === "failed") {
      const reason =
        typeof inner.error_reason === "string" && inner.error_reason
          ? inner.error_reason
          : "The music service could not finish this song.";
      return { status: "failed", error: reason };
    }
    return { status: "queued" };
  }
}

/** Placeholder used only when no key is configured. */
export class UnavailableMusic implements MusicProvider {
  name = "unavailable";

  async createTask(): Promise<{ taskId: string }> {
    throw new MusicProviderError(503, MUSIC_UNAVAILABLE_MESSAGE);
  }

  async pollTask(): Promise<PollResult> {
    throw new MusicProviderError(503, MUSIC_UNAVAILABLE_MESSAGE);
  }
}

/**
 * The provider chain: free Hugging Face Space first when
 * HF_TOKEN is set; if its submit fails and deAPI is configured,
 * fall back to deAPI. Polling routes by the taskId prefix, so a
 * job always polls the engine that started it.
 */
export function getMusicProvider(): MusicProvider {
  const hf = hfToken() ? new HfSpaceMusic() : null;
  const deapi = deapiApiKey() ? new DeApiMusic() : null;
  if (!hf && !deapi) return new UnavailableMusic();
  return {
    name: hf ? hf.name : (deapi as DeApiMusic).name,
    async createTask(input) {
      if (hf) {
        try {
          return await hf.createTask(input);
        } catch (err) {
          if (!deapi) throw err;
          // Free engine could not start it; try the fallback.
          // If the fallback also fails, its honest error (e.g.
          // credit locked) is what the user sees, with the free
          // engine's failure mentioned first when it differs.
          try {
            return await deapi.createTask(input);
          } catch (fallbackErr) {
            if (
              err instanceof MusicProviderError &&
              fallbackErr instanceof MusicProviderError
            ) {
              throw new MusicProviderError(
                fallbackErr.status,
                `${err.message} ${fallbackErr.message}`,
              );
            }
            throw fallbackErr;
          }
        }
      }
      return (deapi as DeApiMusic).createTask(input);
    },
    async pollTask(taskId) {
      if (taskId.startsWith("hf:")) {
        if (!hf) {
          throw new MusicProviderError(503, MUSIC_UNAVAILABLE_MESSAGE);
        }
        return hf.pollTask(taskId);
      }
      // "deapi:<id>" or a bare id from before provider prefixes.
      if (!deapi) {
        throw new MusicProviderError(503, MUSIC_UNAVAILABLE_MESSAGE);
      }
      return deapi.pollTask(taskId);
    },
  };
}
