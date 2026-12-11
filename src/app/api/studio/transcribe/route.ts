// POST /api/studio/transcribe — voice idea to text.
// Multipart: file (audio, max 10 MB). Groq Whisper free plan
// first, Gemini transcription fallback. No sign-in needed.
import { AudioAiError, transcribeAudio } from "@/lib/ai/audio";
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
  try {
    const audio = await validateAudioFile(form.get("file"));
    const transcript = await transcribeAudio(
      audio.bytes,
      audio.filename,
      audio.mimeType,
    );
    return Response.json({ transcript });
  } catch (err) {
    if (err instanceof AudioAiError || err instanceof MusicProviderError) {
      return Response.json(
        { error: err.status === 503 ? "setup" : "provider", message: err.message },
        { status: err.status },
      );
    }
    console.error("Studio transcribe failed:", err instanceof Error ? err.message : err);
    return Response.json(
      { error: "provider", message: "Transcription is busy right now. Please try again." },
      { status: 502 },
    );
  }
}
