// POST /api/songs/voice — "Sing it, AI makes the song".
// Multipart form: audio file (recorded or uploaded, max 10 MB)
// plus style choices. The audio goes to the free Hugging Face
// ACE-Step Space /cover endpoint, which re-performs it as a
// full produced song in the chosen style. Honest limit: this
// is not exact voice cloning or auto-tune of the raw recording.
// Poll the returned song via /api/songs/poll like any other.
import {
  buildMusicPrompt,
  createVoiceCoverTask,
  MUSIC_UNAVAILABLE_MESSAGE,
  MusicProviderError,
} from "@/lib/ai/music";
import { hfToken } from "@/lib/ai/config";
import type { SongGenerationInput, SongVoice } from "@/lib/ai/types";
import { startSongJob } from "@/lib/songJobs";
import {
  formString,
  parseTagField,
  validateAudioFile,
} from "@/lib/audioUpload";

export const maxDuration = 60;

const VOICES: SongVoice[] = ["male", "female", "duet", "choir"];

export async function POST(req: Request) {
  if (!hfToken()) {
    return Response.json(
      { error: "unavailable", message: MUSIC_UNAVAILABLE_MESSAGE },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json(
      { error: "invalid", message: "Please send the audio as a form upload." },
      { status: 400 },
    );
  }

  let audio;
  try {
    audio = await validateAudioFile(form.get("audio"));
  } catch (err) {
    if (err instanceof MusicProviderError) {
      return Response.json(
        { error: "invalid", message: err.message },
        { status: err.status },
      );
    }
    throw err;
  }

  const title = formString(form, "title", 200) || "My Voice Song";
  const idea =
    formString(form, "idea", 500) ||
    "Turn my singing into a full produced song";
  const lyrics = formString(form, "lyrics", 20000);
  const language = formString(form, "language", 60) || "Nepali";
  const mood = formString(form, "mood", 60);
  const voiceRaw = formString(form, "voice", 20);
  const voice = VOICES.includes(voiceRaw as SongVoice)
    ? (voiceRaw as SongVoice)
    : undefined;
  const genres = parseTagField(form.get("genres"));
  const instruments = parseTagField(form.get("instruments"));

  const input: SongGenerationInput = {
    mode: "custom",
    idea,
    title,
    lyrics: lyrics || undefined,
    genres,
    instruments,
    styleTags: [],
    mood: mood || undefined,
    language,
    voice,
    instrumental: form.get("instrumental") === "true",
  };

  return startSongJob(
    {
      title,
      prompt: buildMusicPrompt(input),
      lyrics,
      language,
      styleTags: [...new Set([...genres, ...instruments])],
      mood: mood || null,
      voice: voice ?? null,
      tempo: null,
      songKey: null,
      durationSeconds: null,
      instrumental: input.instrumental ?? false,
      providerName: "huggingface",
    },
    () =>
      createVoiceCoverTask({
        audioBytes: audio.bytes,
        filename: audio.filename,
        mimeType: audio.mimeType,
        input,
      }),
  );
}
