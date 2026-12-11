// POST /api/studio/analyze — AI Song Doctor / singing feedback.
// Multipart: file (audio, max 10 MB) + mode ("song" | "singing").
// Gemini audio understanding on the free tier. No sign-in needed.
import { analyzeAudio, AudioAiError } from "@/lib/ai/audio";
import { validateAudioFile } from "@/lib/audioUpload";
import { MusicProviderError } from "@/lib/ai/music";

export const maxDuration = 120;

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json(
      { error: "invalid", message: "Please upload an audio file." },
      { status: 400 },
    );
  }
  const mode = form.get("mode");
  if (mode !== "song" && mode !== "singing") {
    return Response.json(
      { error: "invalid", message: 'Mode must be "song" or "singing".' },
      { status: 400 },
    );
  }
  try {
    const audio = await validateAudioFile(form.get("file"));
    const analysis = await analyzeAudio(audio.bytes, audio.mimeType, mode);
    return Response.json({ analysis });
  } catch (err) {
    if (err instanceof AudioAiError || err instanceof MusicProviderError) {
      return Response.json(
        { error: err.status === 503 ? "setup" : "provider", message: err.message },
        { status: err.status },
      );
    }
    console.error("Studio analyze failed:", err instanceof Error ? err.message : err);
    return Response.json(
      { error: "provider", message: "AI listening is busy right now. Please try again." },
      { status: 502 },
    );
  }
}
