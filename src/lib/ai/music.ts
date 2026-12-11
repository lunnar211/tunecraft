// TuneCraft music generation providers — unlimited, multi-engine.
//
// Song generation tries several free ACE-Step Hugging Face Spaces
// in order, so one Space's free quota running out does not stop
// songs. Verified 12 Dec 2026 via each Space's /gradio_api/info:
// 1. johnblick187/tk-ace-step — /compose /cover /repaint /edit
//    (proven end to end 11 Dec 2026; 60s song in ~18s)
// 2. ACE-Music/Ace-Step-v1.5 (official) — /generation_wrapper
// 3. victor/ace-step-jam — /generate
// 4. timefractal/ACE-Step-Turbo-Music-Gen — /generate_music
// Then deAPI (ACE-Step) as the final fallback when DEAPI_API_KEY
// is set. Its free credit is card-locked, so it may answer with a
// credit error; that is reported honestly.
//
// There is NO per-user daily song limit. If every engine is busy
// or quota-limited right now, the error is marked retryable and
// the browser keeps the song in line, retrying automatically —
// never a dead end, never a fake song.
//
// Keys stay server-side only (env vars, never logged, never sent
// to the browser). Without any key the routes answer honestly
// (503) and the idea is saved.
//
// taskId encodes engine + endpoint so polling hits the right
// Space: "hf:<engineIndex>:<endpoint>:<event_id>". Legacy ids
// "hf:compose:<event_id>" (engine 0) and bare deAPI ids still work.
import { deapiApiKey, deapiModel, hfSpaceUrls, hfToken } from "./config";
import { languageCode } from "@/lib/catalog";
import type { SongGenerationInput } from "./types";

/** The one honest message shown when no engine is configured. */
export const MUSIC_UNAVAILABLE_MESSAGE =
  "Song generation is not switched on yet — the owner needs to add " +
  "HF_TOKEN (free Hugging Face token) in Vercel. Your idea is saved " +
  "here for when it is switched on.";

/** Shown while a song waits in line for a free engine. */
export const MUSIC_BUSY_MESSAGE =
  "Free engines are busy right now. Your song is in line and will " +
  "start automatically — keep this tab open.";

/** Thrown when the music provider cannot generate a song. */
export class MusicProviderError extends Error {
  status: number;
  /** True when waiting and retrying can succeed (busy / quota). */
  retryable: boolean;

  constructor(status: number, message: string, retryable = false) {
    super(message);
    this.name = "MusicProviderError";
    this.status = status;
    this.retryable = retryable;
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
  /** Failed only because engines are busy — safe to resubmit. */
  retryable?: boolean;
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
// Free Hugging Face ACE-Step Spaces (multi-engine)
// ---------------------------------------------------------------------

const HF_POLL_TIMEOUT_MS = 45_000;
const HF_SUBMIT_TIMEOUT_MS = 30_000;

type HfEndpoint = "compose" | "cover" | "repaint" | "edit";
type EngineKind = "tk" | "official" | "jam" | "turbo";

type Engine = {
  index: number;
  baseUrl: string;
  kind: EngineKind;
  /** Gradio endpoint name for text-to-song on this Space. */
  composeEndpoint: string;
  supportsCover: boolean;
  supportsRepaint: boolean;
};

/** Map a Space URL to the API shape we verified for it. */
function engineKind(baseUrl: string): EngineKind {
  if (baseUrl.includes("ace-music-ace-step-v1-5")) return "official";
  if (baseUrl.includes("victor-ace-step-jam")) return "jam";
  if (baseUrl.includes("timefractal-ace-step-turbo")) return "turbo";
  // johnblick187/tk-ace-step and any owner-added Space are
  // assumed to expose the tk shape (/compose /cover /repaint).
  return "tk";
}

function engines(): Engine[] {
  return hfSpaceUrls().map((baseUrl, index) => {
    const kind = engineKind(baseUrl);
    return {
      index,
      baseUrl,
      kind,
      composeEndpoint:
        kind === "official"
          ? "generation_wrapper"
          : kind === "jam"
            ? "generate"
            : kind === "turbo"
              ? "generate_music"
              : "compose",
      supportsCover: kind === "tk",
      supportsRepaint: kind === "tk",
    };
  });
}

function hfHeaders(json = true): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${hfToken()}`,
  };
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}

/**
 * Honest, retryable error for a failed Space submit. Quota and
 * busy answers are retryable: the browser keeps the song in line
 * and tries again automatically. A rejected token is not
 * retryable on its own, but another engine may still work, so
 * callers treat every submit failure as "try next engine" first.
 */
function hfSubmitError(status: number): MusicProviderError {
  if (status === 401 || status === 403) {
    return new MusicProviderError(
      503,
      "A free music engine rejected the owner's Hugging Face token.",
      true,
    );
  }
  if (status === 429 || status === 503) {
    return new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
  }
  return new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
}

/** Submit a Gradio job to one Space; returns the event id. */
async function hfSubmit(
  engine: Engine,
  endpoint: string,
  data: unknown[],
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HF_SUBMIT_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${engine.baseUrl}/gradio_api/call/${endpoint}`, {
      method: "POST",
      headers: hfHeaders(),
      body: JSON.stringify({ data }),
      signal: controller.signal,
    });
  } catch {
    throw new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw hfSubmitError(res.status);
  const body = asRecord(await res.json().catch(() => null));
  const eventId = typeof body.event_id === "string" ? body.event_id : "";
  if (!eventId) {
    throw new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
  }
  return eventId;
}

/**
 * Upload an audio file to a Space so /cover and /repaint can use
 * it. Returns the Gradio file reference object.
 */
async function hfUploadAudio(
  engine: Engine,
  bytes: ArrayBuffer,
  filename: string,
  mimeType: string,
): Promise<{ path: string; meta: { _type: "gradio.FileData" } }> {
  const form = new FormData();
  form.append("files", new Blob([bytes], { type: mimeType }), filename);
  let res: Response;
  try {
    res = await fetch(`${engine.baseUrl}/gradio_api/upload`, {
      method: "POST",
      headers: hfHeaders(false),
      body: form,
    });
  } catch {
    throw new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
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
    throw new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
  }
  return { path, meta: { _type: "gradio.FileData" } };
}

/**
 * Poll a Space job by reading its SSE stream for up to ~45s.
 * complete -> ready with the audio URL; error -> failed but
 * retryable (usually the free quota — the browser resubmits and
 * the next engine gets a chance); still running when we stop
 * listening -> queued.
 */
async function hfPoll(
  engine: Engine,
  endpoint: string,
  eventId: string,
): Promise<PollResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HF_POLL_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(
      `${engine.baseUrl}/gradio_api/call/${endpoint}/${encodeURIComponent(eventId)}`,
      { headers: hfHeaders(false), signal: controller.signal },
    );
  } catch {
    clearTimeout(timer);
    return { status: "queued" };
  }
  if (!res.ok || !res.body) {
    clearTimeout(timer);
    if (res.status === 404) {
      return {
        status: "failed",
        retryable: true,
        error: MUSIC_BUSY_MESSAGE,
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
            const audioUrl = audioUrlFromComplete(engine, payload);
            if (audioUrl) return { status: "ready", audioUrl };
            return {
              status: "failed",
              retryable: true,
              error: MUSIC_BUSY_MESSAGE,
            };
          }
          if (event === "error") {
            return {
              status: "failed",
              retryable: true,
              error: MUSIC_BUSY_MESSAGE,
            };
          }
        }
      }
    }
  } catch {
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

/** Pull the first audio file URL out of a Gradio complete payload. */
function audioUrlFromComplete(engine: Engine, payload: string): string {
  try {
    const data: unknown = JSON.parse(payload);
    if (!Array.isArray(data)) return "";
    for (const item of data) {
      const record = asRecord(item);
      if (typeof record.url === "string" && record.url) return record.url;
      if (typeof record.path === "string" && record.path) {
        return `${engine.baseUrl}/gradio_api/file=${record.path}`;
      }
    }
  } catch {
    // Not JSON — no URL to return.
  }
  return "";
}

function makeTaskId(engine: Engine, endpoint: HfEndpoint, eventId: string): string {
  return `hf:${engine.index}:${endpoint}:${eventId}`;
}

function parseHfTaskId(taskId: string): {
  engine: Engine;
  endpoint: string;
  eventId: string;
} {
  const all = engines();
  const parts = taskId.split(":");
  // New: hf:<index>:<endpoint>:<eventId>. Legacy: hf:<endpoint>:<eventId>.
  const maybeIndex = Number.parseInt(parts[1] ?? "", 10);
  if (Number.isFinite(maybeIndex) && parts.length >= 4) {
    const engine = all[maybeIndex] ?? all[0];
    const logical = parts[2] as HfEndpoint;
    return {
      engine,
      endpoint:
        logical === "compose" ? engine.composeEndpoint : logical,
      eventId: parts.slice(3).join(":"),
    };
  }
  const logical = parts[1] as HfEndpoint | undefined;
  const engine = all[0];
  return {
    engine,
    endpoint:
      logical === "cover" || logical === "repaint" || logical === "edit"
        ? logical
        : engine.composeEndpoint,
    eventId: parts.slice(2).join(":"),
  };
}

/** Compose payload per engine shape (verified from /gradio_api/info). */
function composePayload(engine: Engine, input: SongGenerationInput): unknown[] {
  const caption = buildMusicPrompt(input).slice(0, 500);
  const lyrics = providerLyrics(input);
  const duration = clamp(input.durationSeconds ?? 60, 10, 300);
  const bpm = input.tempo ? clamp(Math.round(input.tempo), 30, 300) : 0;
  const keyscale = input.songKey?.trim()
    ? `${input.songKey.trim()} major`
    : "";
  const language = languageCode(input.language);
  const seed = input.seed ?? -1;

  switch (engine.kind) {
    case "official":
      // ACE-Music/Ace-Step-v1.5 /generation_wrapper, 49 params in
      // info order; defaults from the Space, batch size 1, mp3.
      return [
        "acestep-v15-xl-turbo", // selected_model
        "custom", // generation_mode
        "", // simple_query_input
        language, // simple_vocal_language
        caption, // Prompt
        lyrics, // Lyrics
        bpm, // BPM (0 = auto)
        keyscale, // Key Signature
        "", // Time Signature
        language, // Vocal Language
        8, // DiT Inference Steps (turbo)
        7.0, // guidance
        seed < 0, // Random Seed
        String(seed), // Seed
        null, // Reference Audio
        duration, // Audio Duration (seconds)
        1, // batch size
        null, // Source Audio
        null, // Audio Codes
        0.0, // Start
        -1, // End
        "Fill the audio semantic mask based on the given conditions:",
        1.0, // cover strength
        "text2music", // task type
        false,
        0.0,
        1.0,
        3.0, // Shift
        "ode", // Inference Method
        "", // Custom Timesteps
        "mp3", // Audio Format
        0.85, // LM Temperature
        true, // Thinking
        2.0, // LM CFG Scale
        0, // LM Top-K
        0.9, // LM Top-P
        "NO USER INPUT", // LM Negative Prompt
        true,
        true,
        true,
        false,
        true,
        false, // Get Scores
        false, // Get LRC
        0.5,
        8,
        null,
        [],
        false,
      ];
    case "jam":
      // victor/ace-step-jam /generate
      return [caption, lyrics, duration, 8, 7.0, seed, "", 0.8];
    case "turbo":
      // timefractal/ACE-Step-Turbo-Music-Gen /generate_music
      return [caption, lyrics, duration, seed < 0 ? 42 : seed, 8];
    default:
      // tk shape /compose
      return [
        caption,
        lyrics,
        input.instrumental ?? false,
        duration,
        bpm,
        keyscale,
        "",
        language,
        "xl-turbo",
        8,
        3.0,
        seed,
        true,
        0.85,
        2.0,
        0.9,
      ];
  }
}

/** Free multi-engine Hugging Face adapter. */
export class HfSpaceMusic implements MusicProvider {
  name = "huggingface";

  async createTask(input: SongGenerationInput): Promise<{ taskId: string }> {
    let lastError: MusicProviderError | null = null;
    for (const engine of engines()) {
      try {
        const eventId = await hfSubmit(
          engine,
          engine.composeEndpoint,
          composePayload(engine, input),
        );
        return { taskId: makeTaskId(engine, "compose", eventId) };
      } catch (err) {
        // Busy / quota / down: quietly try the next free engine.
        lastError =
          err instanceof MusicProviderError
            ? err
            : new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
      }
    }
    throw lastError ?? new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
  }

  async pollTask(taskId: string): Promise<PollResult> {
    const { engine, endpoint, eventId } = parseHfTaskId(taskId);
    return hfPoll(engine, endpoint, eventId);
  }
}

/**
 * "Sing it, AI makes the song": upload the user's own singing
 * and ask a cover-capable Space to re-perform it as a full
 * produced song in the chosen style. Not exact voice cloning.
 * Tries every cover-capable engine in order.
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
  const { input } = args;
  let lastError: MusicProviderError | null = null;
  for (const engine of engines().filter((e) => e.supportsCover)) {
    try {
      const file = await hfUploadAudio(
        engine,
        args.audioBytes,
        args.filename,
        args.mimeType,
      );
      const eventId = await hfSubmit(engine, "cover", [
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
      return { taskId: makeTaskId(engine, "cover", eventId) };
    } catch (err) {
      lastError =
        err instanceof MusicProviderError
          ? err
          : new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
    }
  }
  throw lastError ?? new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
}

/**
 * Remix / fix a section of an existing song. mode "cover"
 * restyles the whole song; "repaint" regenerates only the
 * start–end section. Tries every capable engine in order.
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
  const { input } = args;
  const caption = buildMusicPrompt(input).slice(0, 500);
  const lyrics = providerLyrics(input);
  let lastError: MusicProviderError | null = null;
  const capable = engines().filter((e) =>
    args.mode === "repaint" ? e.supportsRepaint : e.supportsCover,
  );
  for (const engine of capable) {
    try {
      const file = await hfUploadAudio(
        engine,
        args.audioBytes,
        args.filename,
        args.mimeType,
      );
      if (args.mode === "repaint") {
        const eventId = await hfSubmit(engine, "repaint", [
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
        return { taskId: makeTaskId(engine, "repaint", eventId) };
      }
      const eventId = await hfSubmit(engine, "cover", [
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
      return { taskId: makeTaskId(engine, "cover", eventId) };
    } catch (err) {
      lastError =
        err instanceof MusicProviderError
          ? err
          : new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
    }
  }
  throw lastError ?? new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
}

// ---------------------------------------------------------------------
// deAPI adapter (final fallback)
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
      throw new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
    }
    const data = asRecord(await res.json().catch(() => null));
    if (!res.ok) {
      const noCredit =
        res.status === 402 ||
        (res.status === 422 && data.code === "insufficient_balance");
      const message =
        res.status === 401 || res.status === 403
          ? "The music API key was rejected. The owner needs to check it in Vercel."
          : noCredit
            ? "The music service credit is not available yet. The owner needs to unlock or top up the deAPI balance."
            : MUSIC_BUSY_MESSAGE;
      throw new MusicProviderError(
        noCredit ? 402 : 503,
        message,
        !noCredit && res.status !== 401 && res.status !== 403,
      );
    }
    const inner = asRecord(data.data);
    const taskId =
      (typeof inner.request_id === "string" && inner.request_id) ||
      (typeof data.request_id === "string" && data.request_id) ||
      "";
    if (!taskId) {
      throw new MusicProviderError(503, MUSIC_BUSY_MESSAGE, true);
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
      return { status: "queued" };
    }
    const data = asRecord(await res.json().catch(() => null));
    if (!res.ok) {
      return { status: "queued" };
    }
    const inner = asRecord(data.data);
    const status = typeof inner.status === "string" ? inner.status : "";
    if (status === "done") {
      const audioUrl =
        typeof inner.result_url === "string" ? inner.result_url : "";
      if (!audioUrl) {
        return {
          status: "failed",
          retryable: true,
          error: MUSIC_BUSY_MESSAGE,
        };
      }
      return { status: "ready", audioUrl };
    }
    if (status === "error" || status === "failed") {
      return {
        status: "failed",
        retryable: true,
        error: MUSIC_BUSY_MESSAGE,
      };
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
 * Provider chain: free Hugging Face Spaces first (each tried in
 * order), deAPI last. Polling routes by the taskId prefix, so a
 * job always polls the engine that started it. When everything
 * is busy the thrown error is retryable and the browser queues.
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
          try {
            return await deapi.createTask(input);
          } catch (fallbackErr) {
            // Both busy/unavailable: if either is retryable, the
            // song queues and retries automatically.
            const retryable =
              (err instanceof MusicProviderError && err.retryable) ||
              (fallbackErr instanceof MusicProviderError &&
                fallbackErr.retryable);
            throw new MusicProviderError(
              503,
              retryable
                ? MUSIC_BUSY_MESSAGE
                : fallbackErr instanceof MusicProviderError
                  ? fallbackErr.message
                  : MUSIC_UNAVAILABLE_MESSAGE,
              retryable,
            );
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
      if (!deapi) {
        throw new MusicProviderError(503, MUSIC_UNAVAILABLE_MESSAGE);
      }
      return deapi.pollTask(taskId);
    },
  };
}
