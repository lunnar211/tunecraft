// Premium audio AI on free tiers — server only.
// - Song Doctor / singing feedback: Gemini audio understanding
//   (free tier, inline audio up to 20 MB request; we cap at 10 MB).
// - Transcription: Groq Whisper free plan (8 audio-hours/day),
//   Gemini transcription as fallback.
// - DJ voiceover: Groq Orpheus TTS (free plan, English, 200 chars),
//   ElevenLabs free plan as fallback ONLY when the owner pastes
//   ELEVENLABS_API_KEY in Vercel (10k credits/month, non-commercial).
// Keys are read from env vars, never logged, never sent to browser.
import {
  elevenLabsApiKey,
  elevenLabsVoiceId,
  geminiApiKey,
  geminiModel,
  groqApiKey,
} from "./config";

const REQUEST_TIMEOUT_MS = 55_000;

export class AudioAiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  providerName: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new AudioAiError(
        502,
        `${providerName} took too long. Please try a shorter clip.`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function geminiText(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const candidates = (data as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const first = candidates[0] as { content?: unknown };
  if (typeof first.content !== "object" || first.content === null) return null;
  const parts = (first.content as { parts?: unknown }).parts;
  if (!Array.isArray(parts)) return null;
  const texts = parts
    .map((part) =>
      typeof part === "object" && part !== null
        ? (part as { text?: unknown }).text
        : null,
    )
    .filter((text): text is string => typeof text === "string");
  return texts.length > 0 ? texts.join("") : null;
}

/** Gemini mime types for audio understanding. */
const GEMINI_AUDIO_MIME: Record<string, string> = {
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/mpeg": "audio/mp3",
  "audio/mp3": "audio/mp3",
  "audio/ogg": "audio/ogg",
  "audio/flac": "audio/flac",
  "audio/aac": "audio/aac",
  "audio/mp4": "audio/aac",
  "audio/x-m4a": "audio/aac",
};

export function geminiAudioMime(mimeType: string): string | null {
  return GEMINI_AUDIO_MIME[mimeType.toLowerCase()] ?? null;
}

async function geminiAudioPrompt(
  bytes: ArrayBuffer,
  mimeType: string,
  prompt: string,
): Promise<string> {
  const mime = geminiAudioMime(mimeType);
  if (!mime) {
    throw new AudioAiError(
      400,
      "Please use a WAV, MP3, OGG, FLAC or M4A audio file for AI analysis.",
    );
  }
  const base64 = Buffer.from(bytes).toString("base64");
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel())}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiApiKey(),
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType: mime, data: base64 } },
            ],
          },
        ],
      }),
    },
    "Gemini",
    // Audio listening is slower than text; give it room (the
    // route allows 120 s). MP3 answers fast, WAV can take a minute.
    110_000,
  );
  if (!res.ok) {
    throw new AudioAiError(
      502,
      res.status === 429
        ? "The free AI listening quota is busy right now. Please try again in a few minutes."
        : "The AI listening service could not read that audio. Please try again.",
    );
  }
  const text = geminiText((await res.json()) as unknown);
  if (!text?.trim()) {
    throw new AudioAiError(502, "The AI returned no analysis. Please try again.");
  }
  return text.trim();
}

export type AnalyzeMode = "song" | "singing";

const ANALYZE_PROMPTS: Record<AnalyzeMode, string> = {
  song: [
    "You are TuneCraft Song Doctor, a friendly music producer giving feedback in simple, clear English.",
    "Listen to this song clip and answer with these exact headings, short paragraphs or bullets under each:",
    "## What I hear — genre, mood, main instruments or sounds, tempo feel (slow/medium/fast, approximate BPM only if you are fairly confident), vocal style if any.",
    "## Strong points — 2-3 things that work well.",
    "## Make it better — 3 practical, specific improvements (melody, rhythm, mix, structure, lyrics if heard).",
    "## Next step — one simple action the maker can do today in TuneCraft (for example remix, fix-a-part, new chorus, mastering preset).",
    "Be honest: if the clip is silent, noise, or speech only, say so plainly instead of inventing music. Never claim to identify a copyrighted song or artist. Keep the whole answer under 320 words.",
  ].join("\n"),
  singing: [
    "You are the TuneCraft AI singing instructor giving kind, simple-English feedback on a short singing recording.",
    "Answer with these exact headings, short bullets under each:",
    "## What I hear — voice type feel, range feel, language if clear, song style.",
    "## Good things — 2-3 strengths (pitch steadiness, rhythm, emotion, breath, clarity).",
    "## Practise this — 2-3 specific exercises for the weakest points you heard, with simple steps.",
    "## Encouragement — one warm closing line and a suggested TuneCraft Coach tool (warm-up, pitch practice, range finder, plan).",
    "Safety: no medical claims or diagnoses. If the voice sounds strained or hoarse, gently suggest rest and water, and a doctor if pain continues. If there is no singing (silence, noise, talking only), say so plainly. Keep the whole answer under 280 words.",
  ].join("\n"),
};

export async function analyzeAudio(
  bytes: ArrayBuffer,
  mimeType: string,
  mode: AnalyzeMode,
): Promise<string> {
  if (!geminiApiKey()) {
    throw new AudioAiError(
      503,
      "AI listening needs GEMINI_API_KEY in Vercel. The owner can add it free from Google AI Studio.",
    );
  }
  return geminiAudioPrompt(bytes, mimeType, ANALYZE_PROMPTS[mode]);
}

/** Groq Whisper first (free plan), Gemini transcription fallback. */
export async function transcribeAudio(
  bytes: ArrayBuffer,
  filename: string,
  mimeType: string,
): Promise<string> {
  const failures: string[] = [];
  if (groqApiKey()) {
    try {
      const form = new FormData();
      form.append(
        "file",
        new Blob([bytes], { type: mimeType || "audio/wav" }),
        filename,
      );
      form.append("model", "whisper-large-v3-turbo");
      form.append("response_format", "json");
      const res = await fetchWithTimeout(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${groqApiKey()}` },
          body: form,
        },
        "Groq Whisper",
      );
      if (!res.ok) throw new Error(`Groq Whisper failed (${res.status}).`);
      const data = (await res.json()) as { text?: unknown };
      if (typeof data.text === "string" && data.text.trim()) {
        return data.text.trim();
      }
      throw new Error("Groq Whisper returned no words.");
    } catch (err) {
      failures.push(err instanceof Error ? err.message : "Groq failed.");
    }
  }
  if (geminiApiKey() && geminiAudioMime(mimeType)) {
    try {
      return await geminiAudioPrompt(
        bytes,
        mimeType,
        "Transcribe the speech or singing in this audio exactly, in its original language and script. If it is humming or melody with no words, reply with exactly: [humming, no words]. Reply with the transcript only, no explanation.",
      );
    } catch (err) {
      failures.push(err instanceof Error ? err.message : "Gemini failed.");
    }
  }
  if (failures.length === 0) {
    throw new AudioAiError(
      503,
      "Transcription needs GROQ_API_KEY or GEMINI_API_KEY in Vercel.",
    );
  }
  throw new AudioAiError(
    502,
    "Transcription is busy right now. Please try again in a few minutes.",
  );
}

export const VOICEOVER_VOICES = [
  { id: "autumn", label: "Autumn (female)" },
  { id: "diana", label: "Diana (female)" },
  { id: "hannah", label: "Hannah (female)" },
  { id: "austin", label: "Austin (male)" },
  { id: "daniel", label: "Daniel (male)" },
  { id: "troy", label: "Troy (male)" },
] as const;

export type VoiceoverResult = {
  bytes: ArrayBuffer;
  contentType: string;
  provider: string;
};

/**
 * DJ intro / voiceover audio. Groq Orpheus free plan first
 * (English, max 200 characters, WAV). ElevenLabs free plan as
 * fallback when ELEVENLABS_API_KEY is pasted (non-commercial).
 * Throws AudioAiError with an honest message when neither works —
 * the UI then offers the browser's own free voice.
 */
export async function generateVoiceover(
  text: string,
  voice: string,
): Promise<VoiceoverResult> {
  const failures: string[] = [];
  if (groqApiKey()) {
    try {
      const res = await fetchWithTimeout(
        "https://api.groq.com/openai/v1/audio/speech",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqApiKey()}`,
          },
          body: JSON.stringify({
            model: "canopylabs/orpheus-v1-english",
            input: text,
            voice,
            response_format: "wav",
          }),
        },
        "Groq voice",
      );
      if (!res.ok) {
        throw new Error(
          res.status === 400 || res.status === 403
            ? "Groq voice needs the Orpheus model terms accepted once in the Groq console (console.groq.com)."
            : `Groq voice failed (${res.status}).`,
        );
      }
      return {
        bytes: await res.arrayBuffer(),
        contentType: "audio/wav",
        provider: "groq-orpheus",
      };
    } catch (err) {
      failures.push(err instanceof Error ? err.message : "Groq voice failed.");
    }
  }
  if (elevenLabsApiKey()) {
    try {
      const res = await fetchWithTimeout(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(elevenLabsVoiceId())}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "xi-api-key": elevenLabsApiKey(),
          },
          body: JSON.stringify({
            text,
            // Flash models use half credits on the free plan.
            model_id: "eleven_flash_v2_5",
          }),
        },
        "ElevenLabs",
      );
      if (!res.ok) throw new Error(`ElevenLabs failed (${res.status}).`);
      return {
        bytes: await res.arrayBuffer(),
        contentType: "audio/mpeg",
        provider: "elevenlabs",
      };
    } catch (err) {
      failures.push(err instanceof Error ? err.message : "ElevenLabs failed.");
    }
  }
  throw new AudioAiError(
    502,
    failures.length > 0
      ? `${failures.join(" ")} You can still use the free browser voice below.`
      : "Voiceover needs GROQ_API_KEY in Vercel. You can still use the free browser voice below.",
  );
}
