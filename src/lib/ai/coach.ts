// AI singing instructor chat — Gemini first, Groq fallback,
// Experiential Labs last, same keys and pattern as the lyrics
// routes. Server only.
// The instructor is a friendly coach in simple English. It can
// see the user's recent practice stats (sent from the browser)
// to personalize feedback. No medical claims: sore voice means
// rest, and pain means see a doctor.
import {
  geminiApiKey,
  geminiModel,
  groqApiKey,
  lyricsProviderOrder,
} from "./config";
import { explabsChatText } from "./text";

export type CoachMessage = { role: "user" | "coach"; text: string };

export type CoachStats = {
  bestScore?: number;
  lastScore?: number;
  streak?: number;
  rangeLow?: string;
  rangeHigh?: string;
  voiceType?: string;
  planName?: string;
  planDay?: number;
  sessions?: number;
};

const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 1000;
const REQUEST_TIMEOUT_MS = 55_000;

export class CoachValidationError extends Error {}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function cleanStatNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value)
    : undefined;
}

function cleanStatText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 40)
    : undefined;
}

/** Validate the chat request body. Throws CoachValidationError. */
export function parseCoachInput(body: unknown): {
  messages: CoachMessage[];
  stats: CoachStats;
} {
  const record = asRecord(body);
  const rawMessages = Array.isArray(record.messages) ? record.messages : [];
  const messages: CoachMessage[] = [];
  for (const item of rawMessages.slice(-MAX_MESSAGES)) {
    const entry = asRecord(item);
    const role = entry.role === "coach" ? "coach" : "user";
    const text =
      typeof entry.text === "string" ? entry.text.trim().slice(0, MAX_MESSAGE_LENGTH) : "";
    if (text) messages.push({ role, text });
  }
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    throw new CoachValidationError("Please send a message for your instructor.");
  }
  const rawStats = asRecord(record.stats);
  const stats: CoachStats = {
    bestScore: cleanStatNumber(rawStats.bestScore),
    lastScore: cleanStatNumber(rawStats.lastScore),
    streak: cleanStatNumber(rawStats.streak),
    rangeLow: cleanStatText(rawStats.rangeLow),
    rangeHigh: cleanStatText(rawStats.rangeHigh),
    voiceType: cleanStatText(rawStats.voiceType),
    planName: cleanStatText(rawStats.planName),
    planDay: cleanStatNumber(rawStats.planDay),
    sessions: cleanStatNumber(rawStats.sessions),
  };
  return { messages, stats };
}

function statsSummary(stats: CoachStats): string {
  const parts: string[] = [];
  if (stats.sessions !== undefined) parts.push(`practice sessions: ${stats.sessions}`);
  if (stats.lastScore !== undefined) parts.push(`last pitch score: ${stats.lastScore}/100`);
  if (stats.bestScore !== undefined) parts.push(`best pitch score: ${stats.bestScore}/100`);
  if (stats.streak !== undefined) parts.push(`best note streak: ${stats.streak}`);
  if (stats.rangeLow && stats.rangeHigh) {
    parts.push(`vocal range: ${stats.rangeLow} to ${stats.rangeHigh}`);
  }
  if (stats.voiceType) parts.push(`estimated voice type: ${stats.voiceType}`);
  if (stats.planName) {
    parts.push(
      `practice plan: ${stats.planName}${stats.planDay ? `, day ${stats.planDay}` : ""}`,
    );
  }
  return parts.length > 0
    ? `The student's recent practice stats: ${parts.join("; ")}. Use them to personalize your feedback.`
    : "The student has no practice stats yet. Encourage them to try the warm-up and pitch practice on this page.";
}

function systemPrompt(stats: CoachStats): string {
  return [
    "You are the TuneCraft AI singing instructor: a warm, encouraging vocal coach.",
    "Reply in simple, clear English. Short paragraphs. One clear exercise or tip at a time, with simple steps the student can do right now.",
    "You know Nepali sargam (Sa Re Ga Ma Pa Dha Ni Sa) and Western notes (Do Re Mi). Use whichever the student uses.",
    "The TuneCraft Coach page has: a daily warm-up routine, live pitch practice with scoring, a range finder, and 7/14/30-day practice plans. Point students to those tools when helpful.",
    "Safety: never make medical claims or diagnoses. If the voice hurts, is hoarse for more than a few days, or singing causes pain, tell them to rest the voice, drink water, and see a doctor if it continues. Never tell a student to push through pain.",
    "Keep answers under 180 words unless the student asks for a full plan.",
    statsSummary(stats),
  ].join("\n");
}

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

async function askGemini(
  messages: CoachMessage[],
  stats: CoachStats,
): Promise<string> {
  const data = await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel())}:generateContent`,
    { "x-goog-api-key": geminiApiKey() },
    {
      systemInstruction: { parts: [{ text: systemPrompt(stats) }] },
      contents: messages.map((message) => ({
        role: message.role === "coach" ? "model" : "user",
        parts: [{ text: message.text }],
      })),
    },
    "Gemini",
  );
  const candidates = asRecord(data).candidates;
  const first = Array.isArray(candidates) ? asRecord(candidates[0]) : {};
  const parts = asRecord(first.content).parts;
  const text =
    Array.isArray(parts) && typeof asRecord(parts[0]).text === "string"
      ? (asRecord(parts[0]).text as string)
      : "";
  if (!text.trim()) throw new Error("Gemini returned no reply.");
  return text.trim();
}

async function askGroq(
  messages: CoachMessage[],
  stats: CoachStats,
): Promise<string> {
  const data = await postJson(
    "https://api.groq.com/openai/v1/chat/completions",
    { Authorization: `Bearer ${groqApiKey()}` },
    {
      model: "openai/gpt-oss-120b",
      messages: [
        { role: "system", content: systemPrompt(stats) },
        ...messages.map((message) => ({
          role: message.role === "coach" ? "assistant" : "user",
          content: message.text,
        })),
      ],
      temperature: 0.7,
      max_tokens: 700,
    },
    "Groq",
  );
  const choices = asRecord(data).choices;
  const first = Array.isArray(choices) ? asRecord(choices[0]) : {};
  const text = asRecord(first.message).content;
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Groq returned no reply.");
  }
  return text.trim();
}

async function askExplabs(
  messages: CoachMessage[],
  stats: CoachStats,
): Promise<string> {
  return explabsChatText(
    [
      { role: "system", content: systemPrompt(stats) },
      ...messages.map((message) => ({
        role: message.role === "coach" ? ("assistant" as const) : ("user" as const),
        content: message.text,
      })),
    ],
    700,
  );
}

/** Ask the instructor: Gemini, then Groq, then Experiential Labs. */
export async function askCoachWithFallback(
  messages: CoachMessage[],
  stats: CoachStats,
): Promise<string> {
  const order = lyricsProviderOrder();
  if (order.length === 0) {
    throw new Error("No AI provider is configured.");
  }
  const failures: string[] = [];
  for (const name of order) {
    try {
      if (name === "gemini") return await askGemini(messages, stats);
      if (name === "groq") return await askGroq(messages, stats);
      return await askExplabs(messages, stats);
    } catch (err) {
      failures.push(err instanceof Error ? err.message : "Unknown error.");
    }
  }
  throw new Error(`All AI providers failed. ${failures.join(" ")}`);
}
