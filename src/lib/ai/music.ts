// TuneCraft Phase 2 — music generation provider (deAPI / ACE-Step).
// Keys stay server-side only: DEAPI_API_KEY is read from env and
// never logged or sent to the browser. Without the key, routes
// answer honestly (503) and the idea is saved — never faked.
// deAPI docs (checked 11 Dec 2026): POST /api/v2/audio/music
// returns data.request_id; poll GET /api/v2/jobs/{request_id}
// until data.status is "done" (data.result_url) or "error".
// Lyrics are required non-empty; "[Instrumental]" = no vocals.
// Caption is capped at 300 characters.
import { deapiApiKey, deapiModel } from "./config";
import type { SongGenerationInput } from "./types";

/** The one honest message shown whenever generation is attempted. */
export const MUSIC_UNAVAILABLE_MESSAGE =
  "Song generation is not switched on yet — the owner needs to add " +
  "the music API key in Vercel. Your idea is saved here for when " +
  "it is switched on.";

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

export interface MusicProvider {
  name: string;
  createTask(input: SongGenerationInput): Promise<{ taskId: string }>;
  pollTask(taskId: string): Promise<{
    status: "queued" | "ready" | "failed";
    audioUrl?: string;
    error?: string;
  }>;
}

/** The style prompt for a generation request (kept for the day a
 *  real provider plugs in — the generate route stores it with the
 *  song so the idea is never lost). */
export function buildMusicPrompt(input: SongGenerationInput): string {
  if (input.mode === "simple") return input.idea.trim();
  const parts: string[] = [];
  for (const tag of input.styleTags ?? []) {
    const trimmed = tag.trim();
    if (trimmed) parts.push(trimmed);
  }
  if (input.mood?.trim()) parts.push(input.mood.trim());
  if (input.voice === "female") parts.push("female vocal");
  if (input.voice === "male") parts.push("male vocal");
  const joined = parts.join(", ");
  return joined || input.idea.trim() || "A song";
}

const DEAPI_BASE = "https://api.deapi.ai/api/v2";
const LANGUAGE_CODES: Record<string, string> = {
  nepali: "ne",
  hindi: "hi",
  english: "en",
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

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
    const lyrics = input.instrumental
      ? "[Instrumental]"
      : input.lyrics?.trim() ||
        `[Verse]\n${input.idea.trim()}\n\n[Chorus]\n${input.idea.trim()}`;
    const body: Record<string, unknown> = {
      model,
      caption,
      lyrics,
      duration: clamp(input.durationSeconds ?? 60, isTurbo ? 10 : 30, 300),
      inference_steps: isTurbo ? 8 : 50,
      guidance_scale: isTurbo ? 1 : 7,
      seed: input.seed ?? -1,
      format: "mp3",
      vocal_language:
        LANGUAGE_CODES[input.language.trim().toLowerCase()] ?? input.language,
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
    return { taskId };
  }

  async pollTask(taskId: string): Promise<{
    status: "queued" | "ready" | "failed";
    audioUrl?: string;
    error?: string;
  }> {
    let res: Response;
    try {
      res = await fetch(
        `${DEAPI_BASE}/jobs/${encodeURIComponent(taskId)}`,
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

  async pollTask(): Promise<{
    status: "queued" | "ready" | "failed";
    audioUrl?: string;
    error?: string;
  }> {
    throw new MusicProviderError(503, MUSIC_UNAVAILABLE_MESSAGE);
  }
}

/** deAPI when DEAPI_API_KEY is set, otherwise the honest placeholder. */
export function getMusicProvider(): MusicProvider {
  return deapiApiKey() ? new DeApiMusic() : new UnavailableMusic();
}
