// TuneCraft Phase 2 — AI lyrics providers.
// One adapter interface, so Gemini, Groq and Experiential Labs
// can be swapped or replaced without rewriting the app. Keys stay
// server-side only:
// they are read here from env vars and never logged or sent to
// the browser.
import {
  geminiApiKey,
  geminiModel,
  groqApiKey,
  lyricsProviderOrder,
} from "./config";
import { explabsChatText } from "./text";
import type { LyricsAction, LyricsInput, LyricsOutput } from "./types";

export const MAX_TOPIC_LENGTH = 200;
export const MAX_CONTENT_LENGTH = 20000;

/** Thrown by the parse/validate helpers for bad input (HTTP 400). */
export class LyricsValidationError extends Error {}

// Vercel Hobby functions can run up to 300 s; 55 s keeps us well
// under that and leaves time for the retry/fallback provider.
const REQUEST_TIMEOUT_MS = 55_000;

export interface LyricsProvider {
  name: string;
  generateLyrics(input: LyricsInput): Promise<LyricsOutput>;
  transform(
    action: LyricsAction,
    content: string,
    opts: { language?: string; targetLanguage?: string },
  ): Promise<string>;
}

// --- shared helpers -------------------------------------------------

/** POST JSON with a timeout. Throws a plain Error on HTTP failure. */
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

/** Narrow an unknown value to a string, or return null. */
function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Narrow an unknown value to a string array (keeps only strings). */
function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** Pull the generated text out of a Gemini response. */
function geminiText(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const candidates = (data as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const first = candidates[0] as { content?: unknown };
  if (typeof first.content !== "object" || first.content === null) return null;
  const parts = (first.content as { parts?: unknown }).parts;
  if (!Array.isArray(parts) || parts.length === 0) return null;
  return asString((parts[0] as { text?: unknown }).text);
}

/** Pull the generated text out of a Groq (OpenAI-style) response. */
function groqText(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as { message?: unknown };
  if (typeof first.message !== "object" || first.message === null) return null;
  return asString((first.message as { content?: unknown }).content);
}

function lengthGuide(length: LyricsInput["length"]): string {
  if (length === "short") return "1 verse and 1 chorus";
  if (length === "long") return "3 verses, 1 chorus, and 1 bridge";
  return "2 verses, 1 chorus, and 1 bridge";
}

function maxTokensFor(length: LyricsInput["length"]): number {
  if (length === "short") return 1200;
  if (length === "long") return 3000;
  return 2000;
}

/** First non-empty line, without a section tag, for a fallback title. */
function titleFromContent(content: string): string {
  const firstLine = content
    .split("\n")
    .map((line) => line.replace(/^\[.*?\]\s*/, "").trim())
    .find((line) => line.length > 0);
  if (!firstLine) return "Untitled Song";
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
}

/**
 * Parse model output into LyricsOutput. The prompt asks for JSON
 * {"title","styleTags","content"}, but models do not always obey,
 * so a failed parse falls back to treating the whole text as the
 * lyrics and deriving a title from its first line.
 */
export function parseLyricsOutput(text: string): LyricsOutput {
  const trimmed = text.trim();
  // Try the whole text first, then the largest {...} block inside it.
  const candidates = [trimmed];
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) candidates.push(trimmed.slice(start, end + 1));

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (typeof parsed !== "object" || parsed === null) continue;
      const record = parsed as Record<string, unknown>;
      const content = asString(record.content);
      if (!content || !content.trim()) continue;
      return {
        title: asString(record.title)?.trim() || titleFromContent(content),
        styleTags: asStringArray(record.styleTags),
        content: content.trim(),
      };
    } catch {
      // Not JSON — try the next candidate, then the plain-text fallback.
    }
  }
  return { title: titleFromContent(trimmed), styleTags: [], content: trimmed };
}

// --- validation -----------------------------------------------------

/** Check a request body against LyricsInput. Throws a plain Error. */
export function parseLyricsInput(body: unknown): LyricsInput {
  if (typeof body !== "object" || body === null) {
    throw new LyricsValidationError(
      "Please send topic, genre, mood, language and length.",
    );
  }
  const record = body as Record<string, unknown>;
  const topic = asString(record.topic)?.trim() ?? "";
  const genre = asString(record.genre)?.trim() ?? "";
  const mood = asString(record.mood)?.trim() ?? "";
  const language = asString(record.language)?.trim() ?? "";
  const length = record.length;
  if (!topic || !genre || !mood || !language) {
    throw new LyricsValidationError(
      "Topic, genre, mood and language are all required.",
    );
  }
  if (topic.length > MAX_TOPIC_LENGTH) {
    throw new LyricsValidationError(
      `Topic must be ${MAX_TOPIC_LENGTH} characters or less.`,
    );
  }
  if (length !== "short" && length !== "medium" && length !== "long") {
    throw new LyricsValidationError('Length must be "short", "medium" or "long".');
  }
  return { topic, genre, mood, language, length };
}

/** Check a transform request body. Throws a plain Error. */
export function parseTransformInput(body: unknown): {
  action: LyricsAction;
  content: string;
  targetLanguage?: string;
} {
  if (typeof body !== "object" || body === null) {
    throw new LyricsValidationError(
      "Please send an action and the lyrics to change.",
    );
  }
  const record = body as Record<string, unknown>;
  const action = record.action;
  const content = asString(record.content)?.trim() ?? "";
  const targetLanguage = asString(record.targetLanguage)?.trim() || undefined;
  const actions: LyricsAction[] = [
    "rewrite",
    "rhyme",
    "simplify",
    "translate",
    "extend",
    "rhymes",
    "titles",
    "chorus",
    "hooks",
  ];
  if (typeof action !== "string" || !actions.includes(action as LyricsAction)) {
    throw new LyricsValidationError(
      "Action must be rewrite, rhyme, simplify, translate, extend, rhymes, titles, chorus or hooks.",
    );
  }
  if (!content) {
    throw new LyricsValidationError("Please send the lyrics to change.");
  }
  if (content.length > MAX_CONTENT_LENGTH) {
    throw new LyricsValidationError(
      `Lyrics must be ${MAX_CONTENT_LENGTH} characters or less.`,
    );
  }
  if (action === "translate" && !targetLanguage) {
    throw new LyricsValidationError(
      "Please choose a language to translate into.",
    );
  }
  return { action: action as LyricsAction, content, targetLanguage };
}

// --- prompts --------------------------------------------------------

function generatePrompt(input: LyricsInput): string {
  return [
    "Write ORIGINAL song lyrics only. Never copy or reproduce an existing song.",
    `Topic: ${input.topic}`,
    `Genre: ${input.genre}`,
    `Mood: ${input.mood}`,
    `Language: ${input.language}`,
    `Length: ${lengthGuide(input.length)}.`,
    "Structure the lyrics with section tags: [Intro] [Verse] [Chorus] [Bridge] [Outro].",
    'Reply with JSON only, in this shape: {"title": "song title", "styleTags": ["tag1", "tag2"], "content": "the full lyrics with section tags"}.',
  ].join("\n");
}

function transformPrompt(
  action: LyricsAction,
  content: string,
  opts: { language?: string; targetLanguage?: string },
): string {
  const languageNote = opts.language ? ` The lyrics are in ${opts.language}.` : "";
  switch (action) {
    case "rewrite":
      return `Rewrite these lyrics in fresh, original words. Keep the same meaning, feeling and section tags ([Intro] [Verse] [Chorus] [Bridge] [Outro]).${languageNote}\n\n${content}`;
    case "rhyme":
      return `Improve the rhymes in these lyrics so the lines flow and rhyme better. Keep the same meaning and section tags ([Intro] [Verse] [Chorus] [Bridge] [Outro]).${languageNote}\n\n${content}`;
    case "simplify":
      return `Rewrite these lyrics using simpler, easy words that anyone can understand. Keep the same meaning and section tags ([Intro] [Verse] [Chorus] [Bridge] [Outro]).${languageNote}\n\n${content}`;
    case "translate":
      return `Translate these lyrics into ${opts.targetLanguage ?? "English"} so they can still be SUNG to the same melody: keep each line close to the original line length and syllable count, keep rhymes where possible, and keep the same meaning, feeling and section tags ([Intro] [Verse] [Chorus] [Bridge] [Outro]). After the translated lyrics, add a short section headed "Singability notes:" with 2-3 simple notes about any line that changed length or rhyme.${languageNote}\n\n${content}`;
    case "rhymes":
      return `Give 12 words or short phrases that rhyme with the word or line ending below, in the same language as the input. One per line, no numbering, no explanation. Mix perfect rhymes and near rhymes that sing well.${languageNote}\n\n${content}`;
    case "titles":
      return `Suggest 8 original song titles for these lyrics. One title per line, no numbering, no explanation. Make them short, memorable and singable.${languageNote}\n\n${content}`;
    case "chorus":
      return `Write one catchy, memorable CHORUS (4-8 lines) for these lyrics, in the same language and style. The chorus must repeat one strong hook line, be easy to sing, and match the feeling of the verses. Reply with the chorus only, starting with the tag [Chorus].${languageNote}\n\n${content}`;
    case "hooks":
      return `Give 10 short, catchy hook lines (one line each, no numbering, no explanation) for a song based on the idea or lyrics below, in the same language as the input. Each hook must be original, memorable and easy to sing and repeat.${languageNote}\n\n${content}`;
    case "extend":
      return `Extend these lyrics: add one more verse and, if there is no bridge or outro yet, add them too. Match the same style, language and section tags ([Intro] [Verse] [Chorus] [Bridge] [Outro]).${languageNote}\n\n${content}`;
  }
}

// --- providers ------------------------------------------------------

export class GeminiLyrics implements LyricsProvider {
  name = "gemini";

  async generateLyrics(input: LyricsInput): Promise<LyricsOutput> {
    const data = await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel())}:generateContent`,
      { "x-goog-api-key": geminiApiKey() },
      { contents: [{ parts: [{ text: generatePrompt(input) }] }] },
      "Gemini",
    );
    const text = geminiText(data);
    if (!text || !text.trim()) {
      throw new Error("Gemini returned no lyrics.");
    }
    return parseLyricsOutput(text);
  }

  async transform(
    action: LyricsAction,
    content: string,
    opts: { language?: string; targetLanguage?: string },
  ): Promise<string> {
    const data = await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel())}:generateContent`,
      { "x-goog-api-key": geminiApiKey() },
      {
        contents: [{ parts: [{ text: transformPrompt(action, content, opts) }] }],
      },
      "Gemini",
    );
    const text = geminiText(data);
    if (!text || !text.trim()) {
      throw new Error("Gemini returned no lyrics.");
    }
    return text.trim();
  }
}

export class GroqLyrics implements LyricsProvider {
  name = "groq";

  async generateLyrics(input: LyricsInput): Promise<LyricsOutput> {
    const data = await postJson(
      "https://api.groq.com/openai/v1/chat/completions",
      { Authorization: `Bearer ${groqApiKey()}` },
      {
        model: "openai/gpt-oss-120b",
        messages: [{ role: "user", content: generatePrompt(input) }],
        temperature: 0.7,
        max_tokens: maxTokensFor(input.length),
      },
      "Groq",
    );
    const text = groqText(data);
    if (!text || !text.trim()) {
      throw new Error("Groq returned no lyrics.");
    }
    return parseLyricsOutput(text);
  }

  async transform(
    action: LyricsAction,
    content: string,
    opts: { language?: string; targetLanguage?: string },
  ): Promise<string> {
    const data = await postJson(
      "https://api.groq.com/openai/v1/chat/completions",
      { Authorization: `Bearer ${groqApiKey()}` },
      {
        model: "openai/gpt-oss-120b",
        messages: [{ role: "user", content: transformPrompt(action, content, opts) }],
        temperature: 0.7,
        max_tokens: 2000,
      },
      "Groq",
    );
    const text = groqText(data);
    if (!text || !text.trim()) {
      throw new Error("Groq returned no lyrics.");
    }
    return text.trim();
  }
}

export class ExplabsLyrics implements LyricsProvider {
  name = "explabs";

  async generateLyrics(input: LyricsInput): Promise<LyricsOutput> {
    const text = await explabsChatText(
      [{ role: "user", content: generatePrompt(input) }],
      maxTokensFor(input.length),
    );
    return parseLyricsOutput(text);
  }

  async transform(
    action: LyricsAction,
    content: string,
    opts: { language?: string; targetLanguage?: string },
  ): Promise<string> {
    return explabsChatText(
      [{ role: "user", content: transformPrompt(action, content, opts) }],
      2000,
    );
  }
}

// --- fallback -------------------------------------------------------

function providerFor(name: "gemini" | "groq" | "explabs"): LyricsProvider {
  if (name === "gemini") return new GeminiLyrics();
  if (name === "groq") return new GroqLyrics();
  return new ExplabsLyrics();
}

/**
 * Try each configured provider in order (Gemini first, Groq as
 * fallback, Experiential Labs last). Throws a clear Error only
 * after every provider fails.
 */
export async function generateLyricsWithFallback(
  input: LyricsInput,
): Promise<LyricsOutput> {
  if (input.topic.length > MAX_TOPIC_LENGTH) {
    throw new Error(`Topic must be ${MAX_TOPIC_LENGTH} characters or less.`);
  }
  const order = lyricsProviderOrder();
  if (order.length === 0) {
    throw new Error("No lyrics provider is configured.");
  }
  const failures: string[] = [];
  for (const name of order) {
    try {
      return await providerFor(name).generateLyrics(input);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error.";
      failures.push(`${name}: ${message}`);
    }
  }
  throw new Error(
    `All lyrics providers failed. ${failures.join(" ")}`,
  );
}

/** Same fallback order as generate, for line actions. */
export async function transformWithFallback(
  action: LyricsAction,
  content: string,
  opts: { language?: string; targetLanguage?: string },
): Promise<string> {
  if (content.length > MAX_CONTENT_LENGTH) {
    throw new LyricsValidationError(
      `Lyrics must be ${MAX_CONTENT_LENGTH} characters or less.`,
    );
  }
  const order = lyricsProviderOrder();
  if (order.length === 0) {
    throw new Error("No lyrics provider is configured.");
  }
  const failures: string[] = [];
  for (const name of order) {
    try {
      return await providerFor(name).transform(action, content, opts);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error.";
      failures.push(`${name}: ${message}`);
    }
  }
  throw new Error(
    `All lyrics providers failed. ${failures.join(" ")}`,
  );
}
