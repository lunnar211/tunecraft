// Shared validation for audio uploads (Voice + Remix routes).
// Server only. Accepts the formats browsers record and users
// commonly have; rejects everything else with a plain message.
import { MusicProviderError } from "@/lib/ai/music";

export const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED: Record<string, string[]> = {
  "audio/mpeg": ["mp3"],
  "audio/mp3": ["mp3"],
  "audio/wav": ["wav"],
  "audio/x-wav": ["wav"],
  "audio/wave": ["wav"],
  "audio/mp4": ["m4a", "mp4"],
  "audio/x-m4a": ["m4a"],
  "audio/ogg": ["ogg", "oga"],
  "audio/webm": ["webm"], // Chrome MediaRecorder output
  "audio/flac": ["flac"],
  "audio/aac": ["aac"],
};

export type ValidatedAudio = {
  bytes: ArrayBuffer;
  filename: string;
  mimeType: string;
};

/** Validate an uploaded File; throws MusicProviderError(400) when bad. */
export async function validateAudioFile(
  file: unknown,
): Promise<ValidatedAudio> {
  if (!(file instanceof File) || file.size === 0) {
    throw new MusicProviderError(
      400,
      "Please record your singing or choose an audio file first.",
    );
  }
  if (file.size > MAX_AUDIO_BYTES) {
    throw new MusicProviderError(
      400,
      "That audio file is bigger than 10 MB. Please use a shorter recording.",
    );
  }
  const mimeType = (file.type || "").toLowerCase().split(";")[0].trim();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const allowedExts = ALLOWED[mimeType];
  const extOk = Object.values(ALLOWED).some((exts) => exts.includes(ext));
  if (!allowedExts && !extOk) {
    throw new MusicProviderError(
      400,
      "Please use an MP3, WAV, M4A or OGG audio file.",
    );
  }
  const safeExt = allowedExts?.includes(ext) ? ext : (allowedExts?.[0] ?? ext);
  // Some clients send application/octet-stream; derive the real
  // mime type from the extension so downstream AI calls work.
  const EXT_MIME: Record<string, string> = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    m4a: "audio/mp4",
    mp4: "audio/mp4",
    ogg: "audio/ogg",
    oga: "audio/ogg",
    webm: "audio/webm",
    flac: "audio/flac",
    aac: "audio/aac",
  };
  return {
    bytes: await file.arrayBuffer(),
    filename: `voice.${safeExt}`,
    mimeType: allowedExts ? mimeType : (EXT_MIME[safeExt] ?? "audio/mpeg"),
  };
}

/** Parse a JSON-encoded string array form field, capped. */
export function parseTagField(value: FormDataEntryValue | null): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 40);
  } catch {
    return [];
  }
}

export function formString(
  form: FormData,
  name: string,
  maxLength = 500,
): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}
