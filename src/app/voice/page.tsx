// Voice — "Sing it, AI makes the song".
// Record in the browser or upload audio; the free ACE-Step
// engine re-performs it as a full produced song in the chosen
// style. Honest note shown on the page: this is not exact
// voice cloning or auto-tune of the raw recording.
// Also includes a vocal warm-up / pitch practice tool.
"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  Info,
  Loader2,
  Mic,
  Play,
  Square,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ChipGroup, SingleChips, toggleInList } from "@/components/Chips";
import { GENRES, INSTRUMENTS, LANGUAGES, MOODS, VOICES } from "@/lib/catalog";
import type { SongVoice } from "@/lib/ai/types";
import { saveSessionSong } from "@/lib/sessionSongs";
import {
  outcomeFromResponse,
  QUEUED_MESSAGE,
  submitWithQueueRetry,
  type SubmitOutcome,
} from "@/lib/jobQueue";
import Link from "next/link";
import { downloadAudioLabel, downloadMp3 } from "@/lib/downloads";
import { usePlayer } from "@/lib/player";
import { useSongJob } from "@/lib/useSongJob";
import {
  audioContext,
  detectPitch,
  midiToFrequency,
  playTone,
  type DetectedPitch,
} from "@/lib/webaudio";
import {
  createRecorder,
  extensionForMime,
  micErrorMessage,
  requestMicStream,
} from "@/lib/mic";

const inputClass =
  "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent";
const labelClass = "mb-1.5 block text-sm font-medium";

// Sa Re Ga Ma Pa Dha Ni Sa (C major), for warm-up practice.
const WARMUP_NOTES = [
  { label: "Sa", midi: 60 },
  { label: "Re", midi: 62 },
  { label: "Ga", midi: 64 },
  { label: "Ma", midi: 65 },
  { label: "Pa", midi: 67 },
  { label: "Dha", midi: 69 },
  { label: "Ni", midi: 71 },
  { label: "Sa′", midi: 72 },
];

function PitchPractice() {
  const [listening, setListening] = useState(false);
  const [pitch, setPitch] = useState<DetectedPitch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  function stop() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setListening(false);
    setPitch(null);
  }

  useEffect(() => stop, []);

  async function start() {
    setError(null);
    try {
      const stream = await requestMicStream(true);
      streamRef.current = stream;
      const ctx = audioContext();
      await ctx.resume().catch(() => undefined);
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      setListening(true);
      const tick = () => {
        analyser.getFloatTimeDomainData(buffer);
        setPitch(detectPitch(buffer, ctx.sampleRate));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      setError(
        `${micErrorMessage(err)} You can still tap the notes below to hear them and sing along.`,
      );
    }
  }

  const cents = pitch?.cents ?? 0;
  const inTune = pitch !== null && Math.abs(cents) <= 15;

  return (
    <section
      aria-label="Vocal warm-up and pitch practice"
      className="mt-6 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <h2 className="font-display text-lg font-semibold">
        Vocal warm-up &amp; pitch practice
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Tap a note to hear it, then sing it back. Turn on the microphone
        and TuneCraft shows the note you are singing and whether you are
        in tune. Nothing is recorded or sent anywhere in this tool.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {WARMUP_NOTES.map((note) => (
          <button
            key={note.label}
            type="button"
            onClick={() => playTone(midiToFrequency(note.midi), 1.4)}
            aria-label={`Play ${note.label}`}
            className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-semibold transition-colors duration-200 hover:border-violet-accent/60"
          >
            {note.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {listening ? (
          <button
            type="button"
            onClick={stop}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
          >
            <Square className="h-4 w-4" aria-hidden /> Stop microphone
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
          >
            <Mic className="h-4 w-4" aria-hidden /> Listen to my voice
          </button>
        )}
        <p role="status" className="text-sm">
          {listening ? (
            pitch ? (
              <>
                You are singing{" "}
                <strong className={inTune ? "text-emerald-400" : ""}>
                  {pitch.noteName}
                </strong>{" "}
                ({pitch.frequency.toFixed(0)} Hz,{" "}
                {cents === 0
                  ? "exactly in tune"
                  : cents > 0
                    ? `${cents} cents sharp`
                    : `${Math.abs(cents)} cents flat`}
                ){inTune ? " — in tune!" : ""}
              </>
            ) : (
              "Listening… sing a steady note."
            )
          ) : (
            "Microphone is off."
          )}
        </p>
      </div>
      {listening && (
        <div
          className="relative mt-3 h-2 rounded-full bg-surface-2"
          role="img"
          aria-label={
            pitch
              ? `Pitch ${cents} cents from ${pitch.noteName}`
              : "No pitch detected"
          }
        >
          <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-emerald-400" />
          {pitch && (
            <div
              className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                inTune ? "bg-emerald-400" : "bg-violet-accent"
              }`}
              style={{
                left: `${50 + Math.max(-50, Math.min(50, cents))}%`,
              }}
            />
          )}
        </div>
      )}
      {error && (
        <p role="status" className="mt-3 text-sm text-amber-400">
          {error}
        </p>
      )}
    </section>
  );
}

function VoiceContent() {
  const { playSong } = usePlayer();
  const { job, setJob, pollNote, setPollNote } = useSongJob({
    onRetryable: () => {
      void handleSubmit(true);
    },
  });
  const [queued, setQueued] = useState(false);
  const cancelQueueRef = useRef(false);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [title, setTitle] = useState("");
  const [idea, setIdea] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [genres, setGenres] = useState<string[]>(["Nepali Folk"]);
  const [instruments, setInstruments] = useState<string[]>([
    "Madal",
    "Bansuri",
  ]);
  const [mood, setMood] = useState("Happy");
  const [language, setLanguage] = useState("Nepali");
  const [voice, setVoice] = useState<SongVoice>("female");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number>(0);
  const stopSafetyRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      window.clearInterval(timerRef.current);
      recorderRef.current?.stream
        .getTracks()
        .forEach((track) => track.stop());
    };
  }, []);

  function setAudio(file: File) {
    setAudioFile(file);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setNotice(null);
  }

  function finishRecording() {
    window.clearInterval(timerRef.current);
    window.clearTimeout(stopSafetyRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRecording(false);
    setStarting(false);
    const type = recorderRef.current?.mimeType || "audio/webm";
    const blob = new Blob(chunksRef.current, { type });
    if (blob.size === 0) {
      setNotice(
        "The recording came out empty. Check the microphone permission, sing close to the phone, and try again.",
      );
      return;
    }
    setAudio(
      new File([blob], `my-voice.${extensionForMime(type)}`, { type }),
    );
  }

  async function startRecording() {
    if (recording || starting) return;
    setNotice(null);
    setStarting(true);
    let stream: MediaStream;
    try {
      stream = await requestMicStream();
    } catch (err) {
      setStarting(false);
      setNotice(
        `${micErrorMessage(err)} You can upload an audio file instead.`,
      );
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
        window.clearInterval(timerRef.current);
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        setStarting(false);
        setNotice(
          "Recording stopped with an error. Please try again, or upload an audio file instead.",
        );
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setStarting(false);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= 180) stopRecording();
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      setStarting(false);
      setNotice(micErrorMessage(err));
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      finishRecording();
      return;
    }
    try {
      recorder.stop();
    } catch {
      finishRecording();
      return;
    }
    // Safety: never leave the button stuck if onstop does not fire.
    stopSafetyRef.current = window.setTimeout(finishRecording, 2000);
  }

  async function handleSubmit(isResubmit = false) {
    if (!audioFile || (submitting && !isResubmit)) return;
    setSubmitting(true);
    if (!isResubmit) {
      setNotice(null);
      setPollNote(null);
      setDownloadNote(null);
      setJob(null);
      cancelQueueRef.current = false;
    }
    const submitOnce = async (): Promise<SubmitOutcome> => {
      try {
        const form = new FormData();
        form.append("audio", audioFile);
        form.append("title", title.trim() || "My Voice Song");
        form.append(
          "idea",
          idea.trim() || "Turn my singing into a full produced song",
        );
        form.append("lyrics", lyrics.trim());
        form.append("language", language);
        form.append("mood", mood);
        form.append("voice", voice);
        form.append("genres", JSON.stringify(genres));
        form.append("instruments", JSON.stringify(instruments));
        const res = await fetch("/api/songs/voice", {
          method: "POST",
          body: form,
        });
        return await outcomeFromResponse(res);
      } catch {
        return {
          ok: false,
          busy: false,
          message:
            "Could not reach the song service. Check your connection and try again.",
        };
      }
    };
    try {
      const outcome = await submitWithQueueRetry(submitOnce, {
        onQueued: () => {
          setQueued(true);
          setNotice(QUEUED_MESSAGE);
        },
        isCancelled: () => cancelQueueRef.current,
      });
      setQueued(false);
      if (!outcome.ok) {
        setNotice(outcome.message);
        return;
      }
      setNotice(null);
      if (outcome.song.source === "local") saveSessionSong(outcome.song);
      setJob(outcome.song);
    } finally {
      setSubmitting(false);
      setQueued(false);
    }
  }

  function handleCancelQueue() {
    cancelQueueRef.current = true;
    setQueued(false);
    setSubmitting(false);
    setNotice("Cancelled. Your recording is still here — try any time.");
  }

  async function handleDownload() {
    if (!job) return;
    const result = await downloadMp3(job);
    if (result === "opened") {
      setDownloadNote(
        "Your browser opened the audio instead of saving it — use its menu to save the file.",
      );
    } else if (result === "failed") {
      setDownloadNote("The audio file is not available to download right now.");
    }
  }

  return (
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Sing it, AI makes the song
        </h1>
        <p className="mt-2 leading-relaxed text-muted">
          Record yourself singing — even a rough phone recording — or
          upload an audio file. TuneCraft turns it into a full produced
          song in the style you choose.
        </p>
        <div
          role="note"
          className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-sm leading-relaxed"
        >
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
          <p>
            Honest note: the AI re-sings your song in the chosen style. It
            is not exact voice cloning and not auto-tune of your raw
            recording — those come later. Only upload your own voice.
          </p>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold">
            1. Your singing
          </h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {recording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
              >
                <span
                  aria-hidden
                  className="h-2.5 w-2.5 animate-pulse rounded-full bg-white"
                />
                <Square className="h-4 w-4" aria-hidden />
                Stop recording ({recordSeconds}s)
              </button>
            ) : (
              <button
                type="button"
                disabled={starting}
                onClick={() => void startRecording()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {starting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Mic className="h-4 w-4" aria-hidden />
                )}
                {starting ? "Waiting for mic permission…" : "Record my singing"}
              </button>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface-2 px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground">
              <Upload className="h-4 w-4" aria-hidden />
              Upload audio
              <input
                type="file"
                accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg,audio/webm,.mp3,.wav,.m4a,.ogg"
                className="sr-only"
                aria-label="Upload your singing audio file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) setAudio(file);
                }}
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">
            MP3, WAV, M4A or OGG, up to 10 MB. Sing the main melody
            clearly — 15 to 60 seconds works best.
          </p>
          {audioFile && audioUrl && (
            <div className="mt-4">
              <p className="text-sm">
                Ready: <strong>{audioFile.name}</strong> (
                {(audioFile.size / 1024).toFixed(0)} KB)
              </p>
              <audio
                controls
                src={audioUrl}
                className="mt-2 w-full"
                aria-label="Preview your recording"
              />
            </div>
          )}

          <h2 className="mt-8 font-display text-lg font-semibold">
            2. The style you want
          </h2>
          <div className="mt-4 grid gap-4">
            <div>
              <label htmlFor="voice-title" className={labelClass}>
                Song title
              </label>
              <input
                id="voice-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="My Voice Song"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="voice-idea" className={labelClass}>
                Describe the finished song
              </label>
              <input
                id="voice-idea"
                type="text"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="A joyful wedding song with everyone dancing"
                className={inputClass}
              />
            </div>
            <ChipGroup
              label="Genres"
              options={GENRES}
              selected={genres}
              onToggle={(value) => setGenres(toggleInList(genres, value))}
            />
            <ChipGroup
              label="Instruments"
              options={INSTRUMENTS}
              selected={instruments}
              onToggle={(value) =>
                setInstruments(toggleInList(instruments, value))
              }
            />
            <SingleChips
              label="Mood"
              options={MOODS}
              value={mood}
              onChange={setMood}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="voice-language" className={labelClass}>
                  Language
                </label>
                <select
                  id="voice-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className={inputClass}
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.name}>
                      {lang.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="voice-voice" className={labelClass}>
                  Singer voice
                </label>
                <select
                  id="voice-voice"
                  value={voice}
                  onChange={(e) => setVoice(e.target.value as SongVoice)}
                  className={inputClass}
                >
                  {VOICES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="voice-lyrics" className={labelClass}>
                Lyrics (optional — helps the AI sing the right words)
              </label>
              <textarea
                id="voice-lyrics"
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                rows={4}
                placeholder={"[Verse]\nYour words here…\n\n[Chorus]\n…"}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm leading-relaxed outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent"
              />
            </div>
          </div>

          {notice && (
            <p
              role="status"
              className="mt-5 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm"
            >
              {notice}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!audioFile || submitting || recording}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Mic className="h-4 w-4" aria-hidden />
            )}
            {submitting ? "Sending your singing…" : "Make my song"}
          </button>
          {!audioFile && (
            <p className="mt-2 text-xs text-muted">
              Record or upload your singing first.
            </p>
          )}
          {queued && (
            <p role="status" className="mt-3 text-sm text-amber-400">
              {QUEUED_MESSAGE}{" "}
              <button
                type="button"
                onClick={handleCancelQueue}
                className="font-semibold underline underline-offset-2"
              >
                Cancel
              </button>
            </p>
          )}
          <p className="mt-4 text-sm text-muted">
            Want a stronger singing voice? Train free with the{" "}
            <Link href="/coach" className="font-semibold text-violet-accent underline underline-offset-2">
              Voice Coach + AI Instructor
            </Link>
            .
          </p>
        </div>

        {job && (
          <section
            aria-label="Your voice song"
            className="mt-6 rounded-2xl border border-border bg-surface p-5 sm:p-6"
          >
            <h2 className="font-display text-lg font-semibold">{job.title}</h2>
            <p role="status" className="mt-2 text-sm text-muted">
              {job.status === "queued" &&
                "Queued — the free music service is making your song…"}
              {job.status === "generating" && "Generating your song…"}
              {job.status === "saving" && "Saving your song…"}
              {job.status === "ready" && "Ready — your song is finished."}
              {job.status === "failed" &&
                (job.error ?? "This song could not be finished.")}
            </p>
            {pollNote && job.status !== "ready" && job.status !== "failed" && (
              <p role="status" className="mt-2 text-sm text-muted">
                {pollNote}
              </p>
            )}
            {job.status === "ready" && (
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => playSong(job)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
                >
                  <Play className="h-4 w-4" aria-hidden /> Play
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
                >
                  <Download className="h-4 w-4" aria-hidden />
                  {downloadAudioLabel(job)}
                </button>
              </div>
            )}
            {downloadNote && (
              <p role="status" className="mt-3 text-sm text-muted">
                {downloadNote}
              </p>
            )}
          </section>
        )}

        <PitchPractice />
      </div>
  );
}

export default function VoicePage() {
  return (
    <AppShell>
      <VoiceContent />
    </AppShell>
  );
}
