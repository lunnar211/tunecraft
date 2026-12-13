// POST /api/studio/idea-lyrics — turn a spoken/sung idea
// (transcript) into a full original lyrics draft. Free provider
// chain: Gemini -> Groq -> Experiential Labs -> OpenRouter/
// NVIDIA when keys are pasted.
import { parseLyricsOutput } from "@/lib/ai/lyrics";
import {
  generateTextWithFallback,
  isAnyTextProviderConfigured,
} from "@/lib/ai/text";

export const maxDuration = 60;

const MAX_IDEA_LENGTH = 2000;

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(req: Request) {
  if (!isAnyTextProviderConfigured()) {
    return Response.json(
      {
        error: "setup",
        message:
          "AI lyrics need GEMINI_API_KEY, GROQ_API_KEY or " +
          "EXPLABS_API_KEY in Vercel.",
      },
      { status: 503 },
    );
  }
  let body: unknown;
  try {
    body = (await req.json()) as unknown;
  } catch {
    return Response.json(
      { error: "invalid", message: "Please send a valid JSON body." },
      { status: 400 },
    );
  }
  const record =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : {};
  const idea = asString(record.idea).slice(0, MAX_IDEA_LENGTH);
  const language = asString(record.language).slice(0, 60) || "Nepali";
  const genre = asString(record.genre).slice(0, 60) || "Pop";
  const mood = asString(record.mood).slice(0, 60) || "Happy";
  if (!idea) {
    return Response.json(
      { error: "invalid", message: "Please record or type your song idea first." },
      { status: 400 },
    );
  }
  const prompt = [
    "Write ORIGINAL song lyrics only. Never copy or reproduce an existing song.",
    "A singer shared this spoken/sung idea (it may be rough, mixed language, or just a few lines). Keep their best words and feeling, and grow it into a complete song:",
    `"""${idea}"""`,
    `Language: ${language}. Genre: ${genre}. Mood: ${mood}.`,
    "Length: 2 verses, 1 chorus, and 1 bridge. Make the chorus catchy and easy to sing.",
    "Structure with section tags: [Intro] [Verse] [Chorus] [Bridge] [Outro].",
    'Reply with JSON only: {"title": "song title", "styleTags": ["tag1", "tag2"], "content": "the full lyrics with section tags"}.',
  ].join("\n");
  try {
    const text = await generateTextWithFallback(prompt, 2000);
    return Response.json(parseLyricsOutput(text));
  } catch (err) {
    console.error(
      "Studio idea-lyrics failed:",
      err instanceof Error ? err.message : err,
    );
    return Response.json(
      {
        error: "provider",
        message: "The lyrics service is busy right now. Please try again.",
      },
      { status: 502 },
    );
  }
}
