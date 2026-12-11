// POST /api/studio/voiceover — DJ intro / spoken voiceover.
// JSON: { text (max 200 chars), voice }. Groq Orpheus TTS free
// plan first; ElevenLabs free plan fallback when its key is
// pasted. Returns audio bytes. No sign-in needed.
import { AudioAiError, generateVoiceover, VOICEOVER_VOICES } from "@/lib/ai/audio";

export const maxDuration = 60;

export async function POST(req: Request) {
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
  const text =
    typeof record.text === "string" ? record.text.trim().slice(0, 200) : "";
  const voice = typeof record.voice === "string" ? record.voice : "autumn";
  if (!text) {
    return Response.json(
      { error: "invalid", message: "Please type the words for the voiceover." },
      { status: 400 },
    );
  }
  if (!VOICEOVER_VOICES.some((option) => option.id === voice)) {
    return Response.json(
      { error: "invalid", message: "Please choose a voice from the list." },
      { status: 400 },
    );
  }
  try {
    const result = await generateVoiceover(text, voice);
    return new Response(result.bytes, {
      headers: {
        "Content-Type": result.contentType,
        "X-TuneCraft-Provider": result.provider,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AudioAiError) {
      return Response.json(
        { error: "provider", message: err.message },
        { status: err.status },
      );
    }
    console.error(
      "Studio voiceover failed:",
      err instanceof Error ? err.message : err,
    );
    return Response.json(
      { error: "provider", message: "Voiceover is busy right now. Please try again." },
      { status: 502 },
    );
  }
}
