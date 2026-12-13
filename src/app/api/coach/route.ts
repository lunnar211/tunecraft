// POST /api/coach — AI singing instructor chat. No sign-in
// needed. Gemini first, Groq fallback, Experiential Labs last
// (see lib/ai/coach).
// The browser may send recent practice stats so feedback is
// personal. Honest setup notice when no AI key is configured.
import { isLyricsConfigured } from "@/lib/ai/config";
import {
  askCoachWithFallback,
  CoachValidationError,
  parseCoachInput,
} from "@/lib/ai/coach";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!isLyricsConfigured()) {
    return Response.json(
      {
        error: "setup",
        message:
          "The AI Instructor needs a key. The owner can add " +
          "GEMINI_API_KEY, GROQ_API_KEY or EXPLABS_API_KEY in Vercel. " +
          "The warm-up, " +
          "pitch practice and plans below work without it.",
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
    const { messages, stats } = parseCoachInput(body);
    const reply = await askCoachWithFallback(messages, stats);
    return Response.json({ reply });
  } catch (err) {
    if (err instanceof CoachValidationError) {
      return Response.json(
        { error: "invalid", message: err.message },
        { status: 400 },
      );
    }
    const message = err instanceof Error ? err.message : "Unknown error.";
    console.error("Coach chat failed:", message);
    return Response.json(
      {
        error: "provider",
        message: "Your instructor is busy right now. Please try again.",
      },
      { status: 502 },
    );
  }
}
