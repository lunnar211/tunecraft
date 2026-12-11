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

/**
 * Song generation has NO working provider right now (see
 * ./music.ts for the alternatives checked on 11 Dec 2026).
 * Returns false until a working free music service is found and
 * a real adapter replaces UnavailableMusic. Flip this to true
 * only when a real provider is wired in — the generate/poll
 * routes and the Create page already handle both states.
 */
export function isMusicAvailable(): boolean {
  return false;
}

/** Which lyrics provider answers first. Gemini first, Groq as fallback. */
export function lyricsProviderOrder(): ("gemini" | "groq")[] {
  const order: ("gemini" | "groq")[] = [];
  if (geminiApiKey()) order.push("gemini");
  if (groqApiKey()) order.push("groq");
  return order;
}
