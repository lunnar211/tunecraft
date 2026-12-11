// TuneCraft Phase 2 — music generation provider.
// One adapter interface, so a working provider can be plugged in
// later without rewriting the app. Keys stay server-side only:
// they are read here from env vars and never logged or sent to
// the browser.
//
// NOTE (11 Dec 2026): there is NO working free music service
// right now. The spec's service, ACE-Step's cloud API
// (api.acemusic.ai), returns HTTP 410 "retired" on every task
// endpoint and new key sign-ups are paused. Free alternatives
// checked the same day and found unusable:
//   - Hugging Face (MusicGen / ACE-Step Spaces): excluded —
//     Dipesh said no Hugging Face in Phase 2; HF voice work
//     (Demucs / Seed-VC) belongs to a later phase. MusicGen is
//     also instrumental-only and CC-BY-NC (non-commercial).
//   - Riffusion API: private beta, key only by email request;
//     its free tier is the website, not the API.
//   - Mubert API: no free API tier (API from $49/month);
//     its free plan is the website, and instrumental only.
//   - Pollinations audio: every music model (Lyria, ElevenLabs
//     Music, Stable Audio) is paid-only; the "acestep" model
//     in older docs no longer exists (verified live: HTTP 400).
//   - Boppy: website/app only, no public API.
//   - Suno / Udio / Soundraw / AIVA: paid, no free API.
// So the provider below always answers "not available yet":
// routes return an honest 503 and the idea is saved, never
// faked. When a working free provider is found, replace
// UnavailableMusic with a real adapter implementing the same
// MusicProvider interface and flip isMusicAvailable() in
// ./config.ts — nothing else in the app needs to change.
import type { SongGenerationInput } from "./types";

/** The one honest message shown whenever generation is attempted. */
export const MUSIC_UNAVAILABLE_MESSAGE =
  "Song generation is not available yet — the music service we used " +
  "retired, and no working free music service has been found yet. " +
  "Your idea is saved here for when a working service is added.";

/** Thrown when the music provider cannot generate a song. */
export class MusicProviderError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "MusicProviderError";
    this.status = status;
  }
}

/** Plain-English text for a failed generation. One message for
 *  every failure: there is no provider to report a status for. */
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

/**
 * Placeholder provider: no working free music service exists
 * today, so every call fails honestly instead of faking audio.
 */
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

/** The music provider. Today it is always the unavailable one. */
export function getMusicProvider(): MusicProvider {
  return new UnavailableMusic();
}
