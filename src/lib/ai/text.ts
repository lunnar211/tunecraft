// Generic free-text generation with a long fallback chain, so one
// provider's free quota running out never stops a feature:
// Gemini (free tier) -> Groq (free plan) -> Experiential Labs
// (only if EXPLABS_API_KEY is pasted in Vercel) -> OpenRouter
// ":free" models (only if OPENROUTER_API_KEY is pasted) ->
// NVIDIA NIM free prototyping (only if NVIDIA_API_KEY is pasted).
// Keys stay server-side only and are never logged.
import {
  explabsApiKey,
  explabsModel,
  geminiApiKey,
  geminiModel,
  groqApiKey,
  nvidiaApiKey,
  nvidiaModel,
  openRouterApiKey,
} from "./config";

const REQUEST_TIMEOUT_MS = 55_000;

export class TextValidationError extends Error {}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  providerName: string,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`${providerName} request failed (${res.status}).`);
    }
    return (await res.json()) as unknown;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`${providerName} timed out. Please try again.`);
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

function chatText(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as { message?: unknown };
  if (typeof first.message !== "object" || first.message === null) return null;
  const content = (first.message as { content?: unknown }).content;
  return typeof content === "string" ? content : null;
}

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

/**
 * One OpenAI-compatible chat/completions call returning trimmed
 * text. Shared by every OpenAI-style provider here and by the
 * lyrics/coach Experiential Labs fallbacks, so the request shape,
 * timeout and response parsing live in one place.
 */
export async function openAiChatText(opts: {
  url: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  providerName: string;
  extraHeaders?: Record<string, string>;
}): Promise<string> {
  const data = await postJson(
    opts.url,
    { Authorization: `Bearer ${opts.apiKey}`, ...opts.extraHeaders },
    {
      model: opts.model,
      messages: opts.messages,
      temperature: 0.7,
      max_tokens: opts.maxTokens,
    },
    opts.providerName,
  );
  const text = chatText(data);
  if (!text?.trim()) throw new Error(`${opts.providerName} returned no text.`);
  return text.trim();
}

/** Experiential Labs chat call (api.experientiallabs.ai/v1). */
export function explabsChatText(
  messages: ChatMessage[],
  maxTokens: number,
): Promise<string> {
  return openAiChatText({
    url: "https://api.experientiallabs.ai/v1/chat/completions",
    apiKey: explabsApiKey(),
    model: explabsModel(),
    messages,
    maxTokens,
    providerName: "Experiential Labs",
  });
}

type TextProvider = {
  name: string;
  available: () => boolean;
  run: (prompt: string, maxTokens: number) => Promise<string>;
};

const PROVIDERS: TextProvider[] = [
  {
    name: "gemini",
    available: () => Boolean(geminiApiKey()),
    run: async (prompt) => {
      const data = await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel())}:generateContent`,
        { "x-goog-api-key": geminiApiKey() },
        { contents: [{ parts: [{ text: prompt }] }] },
        "Gemini",
      );
      const text = geminiText(data);
      if (!text?.trim()) throw new Error("Gemini returned no text.");
      return text.trim();
    },
  },
  {
    name: "groq",
    available: () => Boolean(groqApiKey()),
    run: (prompt, maxTokens) =>
      openAiChatText({
        url: "https://api.groq.com/openai/v1/chat/completions",
        apiKey: groqApiKey(),
        model: "openai/gpt-oss-120b",
        messages: [{ role: "user", content: prompt }],
        maxTokens,
        providerName: "Groq",
      }),
  },
  {
    name: "explabs",
    available: () => Boolean(explabsApiKey()),
    run: (prompt, maxTokens) =>
      explabsChatText([{ role: "user", content: prompt }], maxTokens),
  },
  {
    name: "openrouter",
    available: () => Boolean(openRouterApiKey()),
    run: (prompt, maxTokens) =>
      openAiChatText({
        url: "https://openrouter.ai/api/v1/chat/completions",
        apiKey: openRouterApiKey(),
        // Router that picks an available zero-cost model.
        model: "openrouter/free",
        messages: [{ role: "user", content: prompt }],
        maxTokens,
        providerName: "OpenRouter",
        extraHeaders: {
          "HTTP-Referer": "https://tunecraft-iota.vercel.app",
          "X-Title": "TuneCraft",
        },
      }),
  },
  {
    name: "nvidia",
    available: () => Boolean(nvidiaApiKey()),
    run: (prompt, maxTokens) =>
      openAiChatText({
        url: "https://integrate.api.nvidia.com/v1/chat/completions",
        apiKey: nvidiaApiKey(),
        model: nvidiaModel(),
        messages: [{ role: "user", content: prompt }],
        maxTokens,
        providerName: "NVIDIA",
      }),
  },
];

export function isAnyTextProviderConfigured(): boolean {
  return PROVIDERS.some((provider) => provider.available());
}

/** Try every configured free provider in order; throw only if all fail. */
export async function generateTextWithFallback(
  prompt: string,
  maxTokens = 2000,
): Promise<string> {
  const available = PROVIDERS.filter((provider) => provider.available());
  if (available.length === 0) {
    throw new Error("No AI text provider is configured.");
  }
  const failures: string[] = [];
  for (const provider of available) {
    try {
      return await provider.run(prompt, maxTokens);
    } catch (err) {
      failures.push(
        `${provider.name}: ${err instanceof Error ? err.message : "failed"}`,
      );
    }
  }
  throw new Error(`All AI providers failed. ${failures.join(" ")}`);
}
