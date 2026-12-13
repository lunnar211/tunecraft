// POST /api/lyrics/generate — write original lyrics with AI.
// No sign-in needed. Gemini first, Groq fallback, Experiential
// Labs last (see lib/ai/lyrics).
import { isLyricsConfigured } from "@/lib/ai/config";
import {
  generateLyricsWithFallback,
  LyricsValidationError,
  parseLyricsInput,
} from "@/lib/ai/lyrics";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!isLyricsConfigured()) {
    return Response.json(
      {
        error: "setup",
        message:
          "AI lyrics need a key. Add GEMINI_API_KEY, GROQ_API_KEY or " +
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

  try {
    const input = parseLyricsInput(body);
    const output = await generateLyricsWithFallback(input);
    return Response.json(output);
  } catch (err) {
    if (err instanceof LyricsValidationError) {
      return Response.json(
        { error: "invalid", message: err.message },
        { status: 400 },
      );
    }
    const message = err instanceof Error ? err.message : "Unknown error.";
    console.error("Lyrics generate failed:", message);
    return Response.json(
      {
        error: "provider",
        message: "The lyrics service is busy right now. Please try again.",
      },
      { status: 502 },
    );
  }
}
