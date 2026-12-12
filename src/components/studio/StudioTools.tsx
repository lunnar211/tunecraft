// Premium Studio tools built on free AI resources (12 Dec 2026):
// AI Song Doctor + singing feedback (Gemini listening), voice idea
// to lyrics (Groq Whisper + free LLM chain), DJ voiceover (Groq
// Orpheus TTS, ElevenLabs fallback, browser voice always free),
// and mastering presets rendered in the browser. No login needed;
// recordings are sent only for the AI step the user taps.
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  Loader2,
  Mic,
  Play,
  Send,
  Sparkles,
  Square,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import { GENRES, LANGUAGES, MOODS } from "@/lib/catalog";
import { downloadBlob } from "@/lib/downloads";
import { MASTER_PRESETS, masterAudio, toAiMp3 } from "@/lib/studioAudio";
import {
  createRecorder,
  extensionForMime,
  micErrorMessage,
  requestMicStream,
} from "@/lib/mic";

const primaryButton =
  "inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";
const ghostButton =
  "inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40";
const inputClass =
  "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent";
const labelClass = "mb-1.5 block text-sm font-medium";

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: unknown };
    if (typeof data.message === "string" && data.message) return data.message;
  } catch {
    // Non-JSON error — use the fallback.
  }
  return fallback;
}

/** Render the AI's markdown-ish answer as simple headings + lines. */
function AiAnswer({ text }: { text: string }) {
  return (
    <div
      role="status"
      className="mt-4 rounded-xl border border-border bg-background p-4 text-sm leading-relaxed"
    >
      {text.split("\n").map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith("##")) {
          return (
            <h4 key={index} className="mt-3 font-display font-semibold first:mt-0">
              {trimmed.replace(/^#+\s*/, "")}
            </h4>
          );
        }
        return (
          <p key={index} className="mt-1 text-muted">
            {trimmed.replace(/\*\*/g, "")}
          </p>
        );
      })}
    </div>
  );
}

type CaptureProps = {
  id: string;
  maxRecordSeconds: number;
  file: Blob | null;
  fileName: string;
  onFile: (file: Blob | null, name: string) => void;
  recordLabel: string;
};

/** Record with the mic or upload an audio file, with preview. */
function AudioCapture({
  id,
  maxRecordSeconds,
  file,
  fileName,
  onFile,
  recordLabel,
}: CaptureProps) {
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const levelRafRef = useRef<number>(0);
  const stopSafetyRef = useRef<number | null>(null);
  const previewUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : ""),
    [file],
  );

  function cleanupStream() {
    cancelAnimationFrame(levelRafRef.current);
    setLevel(0);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (stopSafetyRef.current) window.clearTimeout(stopSafetyRef.current);
    stopSafetyRef.current = null;
  }

  useEffect(() => {
    return () => {
      cleanupStream();
      if (recorderRef.current?.state === "recording") {
        try {
          recorderRef.current.stop();
        } catch {
          // Already stopping — tracks are cleaned up above.
        }
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function finishRecording() {
    const recorder = recorderRef.current;
    const type = recorder?.mimeType || "audio/webm";
    const blob = new Blob(chunksRef.current, { type });
    cleanupStream();
    setRecording(false);
    setStarting(false);
    if (blob.size === 0) {
      setError(
        "The recording came out empty. Check the microphone permission, speak close to the phone, and try again.",
      );
      return;
    }
    onFile(blob, `my-recording.${extensionForMime(type)}`);
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      cleanupStream();
      setRecording(false);
      return;
    }
    try {
      recorder.stop();
    } catch {
      finishRecording();
      return;
    }
    // Safety: if onstop never fires (some WebViews), finish anyway
    // so the button can never get stuck.
    stopSafetyRef.current = window.setTimeout(finishRecording, 2000);
  }

  async function startRecording() {
    if (recording || starting) return;
    setError("");
    setStarting(true);
    let stream: MediaStream;
    try {
      stream = await requestMicStream();
    } catch (err) {
      setStarting(false);
      setError(micErrorMessage(err));
      return;
    }
    try {
      const recorder = createRecorder(stream);
      streamRef.current = stream;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = finishRecording;
      recorder.onerror = () => {
        cleanupStream();
        setRecording(false);
        setStarting(false);
        setError(
          "Recording stopped with an error. Please try again, or upload an audio file instead.",
        );
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setStarting(false);
      setSeconds(0);
      // Live mic level so the user can see the mic hears them.
      try {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new Ctor();
        void ctx.resume().catch(() => undefined);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        let last = 0;
        const tick = (now: number) => {
          analyser.getByteTimeDomainData(data);
          if (now - last > 100) {
            last = now;
            let peak = 0;
            for (const value of data) {
              peak = Math.max(peak, Math.abs(value - 128) / 128);
            }
            setLevel(Math.min(1, peak * 2));
          }
          levelRafRef.current = requestAnimationFrame(tick);
        };
        levelRafRef.current = requestAnimationFrame(tick);
      } catch {
        // Level meter is a nicety; recording continues without it.
      }
      timerRef.current = window.setInterval(() => {
        setSeconds((value) => {
          if (value + 1 >= maxRecordSeconds) stopRecording();
          return value + 1;
        });
      }, 1000);
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      setStarting(false);
      setError(micErrorMessage(err));
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <button
            type="button"
            onClick={stopRecording}
            className={primaryButton}
          >
            <span
              aria-hidden
              className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-400"
            />
            <Square className="h-4 w-4" aria-hidden /> Stop ({seconds}s /{" "}
            {maxRecordSeconds}s)
          </button>
        ) : (
          <button
            type="button"
            disabled={starting}
            onClick={() => void startRecording()}
            className={ghostButton}
          >
            {starting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Mic className="h-4 w-4" aria-hidden />
            )}{" "}
            {starting ? "Waiting for mic permission…" : recordLabel}
          </button>
        )}
        <label htmlFor={id} className={`${ghostButton} cursor-pointer`}>
          <Upload className="h-4 w-4" aria-hidden /> Upload audio
        </label>
        <input
          id={id}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
          className="sr-only"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) onFile(picked, picked.name);
            event.target.value = "";
          }}
        />
        {file && !recording && (
          <span className="text-sm text-muted">{fileName}</span>
        )}
      </div>
      {recording && (
        <div className="mt-3">
          <p role="status" className="text-sm text-muted">
            Recording… speak or sing now. The bar moves when the mic
            hears you.
          </p>
          <div
            className="mt-1.5 h-2.5 w-full max-w-xs overflow-hidden rounded-full bg-surface-2"
            role="img"
            aria-label="Microphone level"
          >
            <div
              className="h-full rounded-full bg-gradient-brand transition-[width] duration-100"
              style={{ width: `${Math.round(level * 100)}%` }}
            />
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-400">
          {error}
        </p>
      )}
      {file && !recording && (
        <audio controls src={previewUrl} className="mt-3 w-full" />
      )}
    </div>
  );
}

// --- AI Song Doctor / singing feedback -------------------------------

export function AiListening({
  mode,
  title,
  blurb,
  recordLabel,
  maxRecordSeconds,
  actionLabel,
}: {
  mode: "song" | "singing";
  title: string;
  blurb: string;
  recordLabel: string;
  maxRecordSeconds: number;
  actionLabel: string;
}) {
  const [file, setFile] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function analyze() {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setAnswer("");
    setNote("");
    try {
      const prepared = await toAiMp3(file, 180);
      if (prepared.trimmed) {
        setNote("Long clip: the AI listened to the first 3 minutes.");
      }
      const form = new FormData();
      form.append("file", prepared.blob, prepared.filename);
      form.append("mode", mode);
      const res = await fetch("/api/studio/analyze", {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        throw new Error(
          await readError(res, "AI listening is busy. Please try again."),
        );
      }
      const data = (await res.json()) as { analysis?: unknown };
      if (typeof data.analysis !== "string" || !data.analysis) {
        throw new Error("The AI returned no feedback. Please try again.");
      }
      setAnswer(data.analysis);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not analyze that audio. Please try a WAV or MP3 file.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">{blurb}</p>
      <div className="mt-4">
        <AudioCapture
          id={`capture-${mode}`}
          maxRecordSeconds={maxRecordSeconds}
          file={file}
          fileName={fileName}
          onFile={(picked, name) => {
            setFile(picked);
            setFileName(name);
          }}
          recordLabel={recordLabel}
        />
      </div>
      <button
        type="button"
        disabled={!file || busy}
        onClick={() => void analyze()}
        className={`${primaryButton} mt-4`}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Sparkles className="h-4 w-4" aria-hidden />
        )}
        {busy ? "AI is listening…" : actionLabel}
      </button>
      {note && (
        <p role="status" className="mt-2 text-xs text-muted">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {error}
        </p>
      )}
      {answer && <AiAnswer text={answer} />}
    </div>
  );
}

// --- Voice idea to lyrics --------------------------------------------

export function VoiceIdeaLyrics() {
  const router = useRouter();
  const [file, setFile] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState("");
  const [idea, setIdea] = useState("");
  const [language, setLanguage] = useState("Nepali");
  const [genre, setGenre] = useState<string>(GENRES[0]);
  const [mood, setMood] = useState<string>(MOODS[0]);
  const [busy, setBusy] = useState<"transcribe" | "lyrics" | null>(null);
  const [lyrics, setLyrics] = useState<{ title: string; content: string } | null>(
    null,
  );
  const [error, setError] = useState("");

  async function transcribe() {
    if (!file || busy) return;
    setBusy("transcribe");
    setError("");
    try {
      const prepared = await toAiMp3(file, 180);
      const form = new FormData();
      form.append("file", prepared.blob, prepared.filename);
      const res = await fetch("/api/studio/transcribe", {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        throw new Error(
          await readError(res, "Transcription is busy. Please try again."),
        );
      }
      const data = (await res.json()) as { transcript?: unknown };
      if (typeof data.transcript !== "string" || !data.transcript.trim()) {
        throw new Error("No words heard. Speak or sing a little louder, then try again.");
      }
      setIdea(data.transcript.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transcription failed.");
    } finally {
      setBusy(null);
    }
  }

  async function makeLyrics() {
    if (!idea.trim() || busy) return;
    setBusy("lyrics");
    setError("");
    try {
      const res = await fetch("/api/studio/idea-lyrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: idea.trim(), language, genre, mood }),
      });
      if (!res.ok) {
        throw new Error(
          await readError(res, "Lyrics service is busy. Please try again."),
        );
      }
      const data = (await res.json()) as {
        title?: unknown;
        content?: unknown;
      };
      if (typeof data.content !== "string" || !data.content) {
        throw new Error("No lyrics came back. Please try again.");
      }
      setLyrics({
        title: typeof data.title === "string" ? data.title : "My Song",
        content: data.content,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lyrics failed.");
    } finally {
      setBusy(null);
    }
  }

  function sendToCreate() {
    if (!lyrics) return;
    try {
      localStorage.setItem(
        "tunecraft-send-to-create",
        JSON.stringify({ title: lyrics.title, lyrics: lyrics.content }),
      );
    } catch {
      // Storage unavailable — user can copy the lyrics manually.
    }
    router.push("/create");
  }

  return (
    <div>
      <h3 className="font-display text-lg font-semibold">
        Voice idea → full lyrics
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Speak or sing your idea — even a few rough lines. Free Whisper
        writes your words down, then AI grows them into a full song you
        can send to Create.
      </p>
      <div className="mt-4">
        <AudioCapture
          id="capture-idea"
          maxRecordSeconds={60}
          file={file}
          fileName={fileName}
          onFile={(picked, name) => {
            setFile(picked);
            setFileName(name);
          }}
          recordLabel="Record your idea"
        />
      </div>
      <button
        type="button"
        disabled={!file || busy !== null}
        onClick={() => void transcribe()}
        className={`${ghostButton} mt-4`}
      >
        {busy === "transcribe" ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Mic className="h-4 w-4" aria-hidden />
        )}
        {busy === "transcribe" ? "Writing your words…" : "Write my words down"}
      </button>

      <div className="mt-4">
        <label htmlFor="idea-text" className={labelClass}>
          Your idea (edit freely)
        </label>
        <textarea
          id="idea-text"
          value={idea}
          onChange={(event) => setIdea(event.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="e.g. Pahad ko hawa, timro maya… a song about missing home"
          className={inputClass}
        />
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="idea-language" className={labelClass}>
            Language
          </label>
          <select
            id="idea-language"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className={inputClass}
          >
            {LANGUAGES.map((option) => (
              <option key={option.code} value={option.name}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="idea-genre" className={labelClass}>
            Genre
          </label>
          <select
            id="idea-genre"
            value={genre}
            onChange={(event) => setGenre(event.target.value)}
            className={inputClass}
          >
            {GENRES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="idea-mood" className={labelClass}>
            Mood
          </label>
          <select
            id="idea-mood"
            value={mood}
            onChange={(event) => setMood(event.target.value)}
            className={inputClass}
          >
            {MOODS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>
      <button
        type="button"
        disabled={!idea.trim() || busy !== null}
        onClick={() => void makeLyrics()}
        className={`${primaryButton} mt-4`}
      >
        {busy === "lyrics" ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Wand2 className="h-4 w-4" aria-hidden />
        )}
        {busy === "lyrics" ? "Writing your song…" : "Make full lyrics"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {error}
        </p>
      )}
      {lyrics && (
        <div className="mt-4 rounded-xl border border-border bg-background p-4">
          <h4 className="font-display font-semibold">{lyrics.title}</h4>
          <pre className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">
            {lyrics.content}
          </pre>
          <button
            type="button"
            onClick={sendToCreate}
            className={`${primaryButton} mt-4`}
          >
            <Send className="h-4 w-4" aria-hidden /> Send to Create — make
            the song
          </button>
        </div>
      )}
    </div>
  );
}

// --- DJ voiceover -----------------------------------------------------

const VOICES = [
  { id: "autumn", label: "Autumn (female)" },
  { id: "diana", label: "Diana (female)" },
  { id: "hannah", label: "Hannah (female)" },
  { id: "austin", label: "Austin (male)" },
  { id: "daniel", label: "Daniel (male)" },
  { id: "troy", label: "Troy (male)" },
];

export function DjVoiceover() {
  const [text, setText] = useState(
    "[cheerful] Welcome to TuneCraft! This is my new song, made free with AI.",
  );
  const [voice, setVoice] = useState("autumn");
  const [busy, setBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState("");
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  async function generate() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/studio/voiceover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.trim(), voice }),
      });
      if (!res.ok) {
        throw new Error(
          await readError(res, "Voiceover is busy. Please try again."),
        );
      }
      const blob = await res.blob();
      setAudioBlob(blob);
      setAudioUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voiceover failed.");
    } finally {
      setBusy(false);
    }
  }

  function browserVoice() {
    const clean = text.replace(/\[[^\]]*\]/g, "").trim();
    if (!clean || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div>
      <h3 className="font-display text-lg font-semibold">DJ intro voiceover</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        A spoken intro for your song, video or reel. Free AI voices
        (English, up to 200 characters). Tip: start with [cheerful],
        [excited] or [whisper] to direct the voice.
      </p>
      <div className="mt-4">
        <label htmlFor="voiceover-text" className={labelClass}>
          Words to speak ({text.length}/200)
        </label>
        <textarea
          id="voiceover-text"
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, 200))}
          rows={2}
          className={inputClass}
        />
      </div>
      <div className="mt-3 max-w-xs">
        <label htmlFor="voiceover-voice" className={labelClass}>
          Voice
        </label>
        <select
          id="voiceover-voice"
          value={voice}
          onChange={(event) => setVoice(event.target.value)}
          className={inputClass}
        >
          {VOICES.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!text.trim() || busy}
          onClick={() => void generate()}
          className={primaryButton}
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden />
          )}
          {busy ? "Making voice…" : "Make voiceover"}
        </button>
        <button
          type="button"
          disabled={!text.trim()}
          onClick={browserVoice}
          className={ghostButton}
        >
          <Play className="h-4 w-4" aria-hidden /> Free browser voice
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {error}
        </p>
      )}
      {audioUrl && audioBlob && (
        <div className="mt-4">
          <audio controls src={audioUrl} className="w-full" />
          <button
            type="button"
            onClick={() =>
              downloadBlob(
                audioBlob,
                audioBlob.type.includes("mpeg")
                  ? "tunecraft-voiceover.mp3"
                  : "tunecraft-voiceover.wav",
              )
            }
            className={`${ghostButton} mt-3`}
          >
            <Download className="h-4 w-4" aria-hidden /> Download voiceover
          </button>
        </div>
      )}
    </div>
  );
}

// --- Mastering --------------------------------------------------------

export function Mastering() {
  const [file, setFile] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState("");
  const [presetId, setPresetId] = useState(MASTER_PRESETS[0].id);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(2);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    blob: Blob;
    url: string;
    beforeDb: number;
    afterDb: number;
    seconds: number;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result?.url]);

  async function master() {
    if (!file || busy) return;
    const preset =
      MASTER_PRESETS.find((option) => option.id === presetId) ??
      MASTER_PRESETS[0];
    setBusy(true);
    setError("");
    try {
      const mastered = await masterAudio(file, preset, {
        fadeInSeconds: fadeIn,
        fadeOutSeconds: fadeOut,
      });
      setResult({ ...mastered, url: URL.createObjectURL(mastered.blob) });
    } catch {
      setError(
        "Could not master that file. Please use a WAV, MP3, M4A or OGG song.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h3 className="font-display text-lg font-semibold">
        Mastering presets
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Make your song louder, clearer and ready to share — EQ, gentle
        compression and loudness normalize, rendered free in your
        browser. Your file never leaves this device.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label htmlFor="master-file" className={`${ghostButton} cursor-pointer`}>
          <Upload className="h-4 w-4" aria-hidden /> Choose song file
        </label>
        <input
          id="master-file"
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
          className="sr-only"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) {
              setFile(picked);
              setFileName(picked.name);
              setResult(null);
            }
            event.target.value = "";
          }}
        />
        {file && <span className="text-sm text-muted">{fileName}</span>}
      </div>
      <div
        className="mt-4 flex flex-wrap gap-2"
        role="radiogroup"
        aria-label="Mastering preset"
      >
        {MASTER_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={presetId === preset.id}
            title={preset.hint}
            onClick={() => setPresetId(preset.id)}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors duration-200 ${
              presetId === preset.id
                ? "border-violet-accent bg-surface-2 text-foreground"
                : "border-border bg-background text-muted hover:text-foreground"
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        {MASTER_PRESETS.find((preset) => preset.id === presetId)?.hint}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3 max-w-md">
        <div>
          <label htmlFor="fade-in" className={labelClass}>
            Fade in (seconds)
          </label>
          <input
            id="fade-in"
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={fadeIn}
            onChange={(event) =>
              setFadeIn(Math.max(0, Math.min(10, Number(event.target.value) || 0)))
            }
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="fade-out" className={labelClass}>
            Fade out (seconds)
          </label>
          <input
            id="fade-out"
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={fadeOut}
            onChange={(event) =>
              setFadeOut(Math.max(0, Math.min(10, Number(event.target.value) || 0)))
            }
            className={inputClass}
          />
        </div>
      </div>
      <button
        type="button"
        disabled={!file || busy}
        onClick={() => void master()}
        className={`${primaryButton} mt-4`}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Wand2 className="h-4 w-4" aria-hidden />
        )}
        {busy ? "Mastering…" : "Master my song"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {error}
        </p>
      )}
      {result && (
        <div className="mt-4 rounded-xl border border-border bg-background p-4">
          <p role="status" className="text-sm text-muted">
            Done — {result.seconds}s song, peak {result.beforeDb} dB →{" "}
            {result.afterDb} dB. Listen, then download your mastered WAV.
          </p>
          <audio controls src={result.url} className="mt-3 w-full" />
          <button
            type="button"
            onClick={() =>
              downloadBlob(
                result.blob,
                `${fileName.replace(/\.[^.]+$/, "") || "song"}-mastered.wav`,
              )
            }
            className={`${ghostButton} mt-3`}
          >
            <Download className="h-4 w-4" aria-hidden /> Download mastered WAV
          </button>
        </div>
      )}
    </div>
  );
}
