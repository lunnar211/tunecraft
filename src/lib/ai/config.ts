// AI provider setup checks — server only.
// Keys live ONLY in server env vars (never NEXT_PUBLIC_, never in
// browser code, never in git). The app must NOT crash when a key
// is missing: routes return a clear setup error and the UI shows
// a setup notice instead of faking a result.

export function geminiApiKey(): string {
  return process.env.GEMINI_API_KEY ?? "";
}

export function groqApiKey(): string {
  return process.env.GROQ_API_KEY ?? "";
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
}

export function isLyricsConfigured(): boolean {
  return Boolean(geminiApiKey() || groqApiKey());
}

export function deapiApiKey(): string {
  return process.env.DEAPI_API_KEY ?? "";
}

export function deapiModel(): string {
  return process.env.DEAPI_MODEL ?? "AceStep_1_5_XL_Turbo_INT8";
}

/**
 * Hugging Face token for the free ACE-Step Space engine.
 * Server only. Create one at huggingface.co/settings/tokens
 * (Read type is enough) and add it in Vercel as HF_TOKEN.
 */
export function hfToken(): string {
  return process.env.HF_TOKEN ?? "";
}

/** The ACE-Step Space that makes songs for free (ZeroGPU). */
export function hfSpaceUrl(): string {
  return (
    process.env.HF_SPACE_URL ??
    "https://johnblick187-tk-ace-step.hf.space"
  ).replace(/\/$/, "");
}

/**
 * All free ACE-Step Spaces tried in order. HF_SPACE_URLS is a
 * comma-separated list of Space base URLs; HF_SPACE_URL (single)
 * still works and goes first. Defaults verified 12 Dec 2026 via
 * each Space's /gradio_api/info:
 * 1. johnblick187/tk-ace-step — /compose /cover /repaint (proven)
 * 2. ACE-Music/Ace-Step-v1.5 (official) — /generation_wrapper
 * 3. victor/ace-step-jam — /generate
 * 4. timefractal/ACE-Step-Turbo-Music-Gen — /generate_music
 * One Space's free quota running out no longer stops songs: the
 * next engine is tried automatically.
 */
export const DEFAULT_HF_SPACE_URLS = [
  "https://johnblick187-tk-ace-step.hf.space",
  "https://ace-music-ace-step-v1-5.hf.space",
  "https://victor-ace-step-jam.hf.space",
  "https://timefractal-ace-step-turbo-music-gen.hf.space",
];

export function hfSpaceUrls(): string[] {
  const fromList = (process.env.HF_SPACE_URLS ?? "")
    .split(",")
    .map((url) => url.trim().replace(/\/$/, ""))
    .filter((url) => /^https:\/\/[a-z0-9.-]+$/i.test(url));
  const single = process.env.HF_SPACE_URL?.trim().replace(/\/$/, "");
  const urls = [
    ...(single ? [single] : []),
    ...(fromList.length > 0 ? fromList : DEFAULT_HF_SPACE_URLS),
  ];
  return [...new Set(urls)];
}

/**
 * Song generation runs on the free Hugging Face ACE-Step Space
 * when HF_TOKEN is set, with deAPI as a fallback when
 * DEAPI_API_KEY is set. Without either key the routes answer
 * honestly instead of faking a song.
 */
export function isMusicAvailable(): boolean {
  return Boolean(hfToken() || deapiApiKey());
}

/** Which lyrics provider answers first. Gemini first, Groq as fallback. */
export function lyricsProviderOrder(): ("gemini" | "groq")[] {
  const order: ("gemini" | "groq")[] = [];
  if (geminiApiKey()) order.push("gemini");
  if (groqApiKey()) order.push("groq");
  return order;
}
