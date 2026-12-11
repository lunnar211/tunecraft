// /create — Song creation (Phase 2).
// Simple mode: one line of text. Custom mode: full control over
// title, lyrics, style, mood, language, voice, tempo, key,
// duration and more. Generation is real: it calls the music
// API, shows the honest job status, and polls until the song is
// ready or fails. When the music service is down, the notice
// says so plainly and the idea is kept.
"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Bookmark,
  Download,
  FileText,
  Info,
  Loader2,
  Music,
  PenLine,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { usePlayer } from "@/lib/player";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  DAILY_LIMIT_GUEST,
  DAILY_LIMIT_SIGNED_IN,
  type Song,
  type SongGenerationInput,
  type SongVoice,
} from "@/lib/ai/types";
import {
  deleteIdea,
  getIdeas,
  getServerIdeas,
  saveIdea,
  subscribeIdeas,
} from "@/lib/savedIdeas";
import { guestSongsToday, saveSessionSong, updateSessionSong } from "@/lib/sessionSongs";
import {
  downloadAudioLabel,
  downloadLyricsTxt,
  downloadMp3,
} from "@/lib/downloads";
import { DURATIONS, GENRES, INSTRUMENTS, LANGUAGES, MOODS, VOICES } from "@/lib/catalog";
import { ChipGroup, SingleChips, toggleInList } from "@/components/Chips";
import { ForYou } from "@/components/ForYou";
import {
  deletePreset,
  getPresets,
  getServerPresets,
  savePreset,
  subscribePresets,
  type StylePreset,
} from "@/lib/presets";
import {
  getServerSessionSongs,
  getSessionSongs,
  subscribeSessionSongs,
} from "@/lib/sessionSongs";
import { tasteProfile } from "@/lib/recommendations";
import { fetchWithRetry } from "@/lib/fetchRetry";

const SEND_KEY = "tunecraft-send-to-create";
const POLL_INTERVAL_MS = 5000;
const POLL_MAX_MS = 10 * 60 * 1000;

const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const STEPS = ["Queued", "Generating", "Saving", "Ready"] as const;

function stepIndex(status: Song["status"]): number {
  switch (status) {
    case "queued":
      return 0;
    case "generating":
      return 1;
    case "saving":
      return 2;
    case "ready":
      return 3;
    default:
      return 0;
  }
}

type Notice = { kind: "unavailable" | "limit" | "error" | "info"; message: string };

const inputClass =
  "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent";
const labelClass = "mb-1.5 block text-sm font-medium";

function CreateForm() {
  const searchParams = useSearchParams();
  const ideas = useSyncExternalStore(subscribeIdeas, getIdeas, getServerIdeas);
  const { playSong } = usePlayer();

  // --- mode + simple fields -------------------------------------------
  const [mode, setMode] = useState<"simple" | "custom">("simple");
  const [idea, setIdea] = useState("");
  const [simpleLanguage, setSimpleLanguage] = useState("Nepali");

  // --- custom fields ----------------------------------------------------
  const [title, setTitle] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [styleTagsText, setStyleTagsText] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [instruments, setInstruments] = useState<string[]>([]);
  const [mood, setMood] = useState("");
  const [language, setLanguage] = useState("Nepali");
  const [voice, setVoice] = useState<SongVoice>("female");
  const [tempo, setTempo] = useState("");
  const [songKey, setSongKey] = useState("");
  const [durationSeconds, setDurationSeconds] = useState("60");
  const [instrumental, setInstrumental] = useState(false);
  const [seed, setSeed] = useState("");
  const [presetName, setPresetName] = useState("");
  const presets = useSyncExternalStore(
    subscribePresets,
    getPresets,
    getServerPresets,
  );
  const sessionSongs = useSyncExternalStore(
    subscribeSessionSongs,
    getSessionSongs,
    getServerSessionSongs,
  );

  function applyPreset(preset: Omit<StylePreset, "id" | "createdAt">) {
    setGenres(preset.genres);
    setInstruments(preset.instruments);
    setMood(preset.mood);
    if (
      preset.voice === "female" ||
      preset.voice === "male" ||
      preset.voice === "duet" ||
      preset.voice === "choir"
    ) {
      setVoice(preset.voice);
    }
    if (preset.language) setLanguage(preset.language);
    setMode("custom");
  }

  function handleSavePreset() {
    const name = presetName.trim();
    if (!name) return;
    savePreset({
      name,
      genres,
      instruments,
      mood,
      voice,
      language,
    });
    setPresetName("");
    setSavedNote(`Style preset "${name}" saved on this device.`);
  }

  // Auto-suggested preset from favourites/history, when there is
  // a clear taste and it is not already saved.
  const taste = tasteProfile(sessionSongs, ideas);
  const suggestedPreset =
    taste.hasHistory && taste.genres.length > 0
      ? {
          name: "My favourite style",
          genres: taste.genres,
          instruments: taste.instruments,
          mood: taste.moods[0] ?? "",
          voice: "female",
          language: taste.languages[0] ?? "Nepali",
        }
      : null;

  // --- account + limits ---------------------------------------------------
  // signedIn starts false when Supabase is not configured at all
  // (pure env check, same on server and client); otherwise null
  // until the effect below learns the session.
  const [signedIn, setSignedIn] = useState<boolean | null>(() =>
    isSupabaseConfigured() ? null : false,
  );
  const [guestCount, setGuestCount] = useState(0);
  const [signedInCount, setSignedInCount] = useState(0);

  // Guest count from this device (render adjustment — settled
  // before commit, like the idea carry-over above).
  const [guestCountLoaded, setGuestCountLoaded] = useState(false);
  if (!guestCountLoaded && typeof window !== "undefined") {
    setGuestCountLoaded(true);
    setGuestCount(guestSongsToday());
  }

  // --- job state -----------------------------------------------------------
  const [job, setJob] = useState<Song | null>(null);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pollNote, setPollNote] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const lastInputRef = useRef<SongGenerationInput | null>(null);
  const jobRef = useRef<Song | null>(null);
  // Keep the ref in step with the job for the polling interval.
  // (A ref write inside an effect is fine; during render it is not.)
  useEffect(() => {
    jobRef.current = job;
  });

  // Carry the idea + preset over from Home/Explore/For-you links
  // (?idea=&genres=&instruments=&mood=&language=&voice=&duration=).
  const [prevParam, setPrevParam] = useState("");
  const paramKey = searchParams.toString();
  if (paramKey !== prevParam) {
    setPrevParam(paramKey);
    const paramIdea = searchParams.get("idea") ?? "";
    if (paramIdea) setIdea(paramIdea);
    const splitParam = (name: string) =>
      (searchParams.get(name) ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    const paramGenres = splitParam("genres");
    const paramInstruments = splitParam("instruments");
    if (paramGenres.length) setGenres(paramGenres);
    if (paramInstruments.length) setInstruments(paramInstruments);
    const paramMood = searchParams.get("mood");
    if (paramMood) setMood(paramMood);
    const paramLanguage = searchParams.get("language");
    if (paramLanguage) {
      setLanguage(paramLanguage);
      setSimpleLanguage(paramLanguage);
    }
    const paramVoice = searchParams.get("voice");
    if (
      paramVoice === "female" ||
      paramVoice === "male" ||
      paramVoice === "duet" ||
      paramVoice === "choir"
    ) {
      setVoice(paramVoice);
    }
    const paramDuration = searchParams.get("duration");
    if (paramDuration) setDurationSeconds(paramDuration);
    if (
      paramGenres.length ||
      paramInstruments.length ||
      paramMood ||
      paramVoice
    ) {
      setMode("custom");
      if (paramIdea && !title) setTitle(paramIdea.slice(0, 80));
    }
  }

  // Lyrics sent from /lyrics: prefill title + lyrics in Custom mode.
  // Render adjustment (same pattern as the idea carry-over above):
  // the state is settled before commit.
  const [sendApplied, setSendApplied] = useState(false);
  if (!sendApplied && typeof window !== "undefined") {
    setSendApplied(true);
    try {
      const raw = localStorage.getItem(SEND_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { title?: unknown; lyrics?: unknown };
        if (typeof parsed.title === "string" && parsed.title) setTitle(parsed.title);
        if (typeof parsed.lyrics === "string" && parsed.lyrics) setLyrics(parsed.lyrics);
        setMode("custom");
        localStorage.removeItem(SEND_KEY);
      }
    } catch {
      // Corrupt carry-over — ignore it and keep the form empty.
    }
  }

  // Account state + today's counts, for the honest daily limit.
  // Every setState here happens inside a promise callback, never
  // synchronously in the effect body.
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return; // signedIn is already false (see above).
    let cancelled = false;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (cancelled) return;
        const isIn = Boolean(data.user);
        setSignedIn(isIn);
        if (!isIn) return;
        return fetch("/api/songs")
          .then((res) => (res.ok ? res.json() : { songs: [] }))
          .then((body: unknown) => {
            if (cancelled) return;
            const songs = (body as { songs?: Song[] }).songs ?? [];
            const today = new Date().toISOString().slice(0, 10);
            setSignedInCount(songs.filter((s) => s.createdAt.slice(0, 10) === today).length);
          })
          .catch(() => undefined);
      })
      .catch(() => {
        if (!cancelled) setSignedIn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Poll the job every 5 seconds while it is unfinished.
  // Stops on ready/failed, and after 10 minutes (the job keeps
  // going on the service side — the song appears in the library).
  useEffect(() => {
    if (!job || job.status === "ready" || job.status === "failed") return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      void (async () => {
        const current = jobRef.current;
        if (!current) return;
        if (Date.now() - startedAt > POLL_MAX_MS) {
          window.clearInterval(timer);
          setPollNote(
            "Still working on the music service's side — it can take a while. Your song will appear in your library when it is ready.",
          );
          return;
        }
        try {
          const res = await fetch("/api/songs/poll", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              current.source === "db"
                ? { songId: current.id }
                : { taskId: current.providerTaskId },
            ),
          });
          if (!res.ok) return; // Transient — keep polling.
          const data: unknown = await res.json();
          if (current.source === "local") {
            const result = data as { status: string; audioUrl?: string; error?: string };
            if (result.status === "ready" && result.audioUrl) {
              updateSessionSong(current.id, { status: "ready", audioUrl: result.audioUrl });
              setJob({ ...current, status: "ready", audioUrl: result.audioUrl });
            } else if (result.status === "failed") {
              const message = result.error ?? "The music service could not finish this song.";
              updateSessionSong(current.id, { status: "failed", error: message });
              setJob({ ...current, status: "failed", error: message });
            } else if (
              result.status === "queued" ||
              result.status === "generating" ||
              result.status === "saving"
            ) {
              setJob({ ...current, status: result.status as Song["status"] });
            }
          } else {
            setJob(data as Song);
          }
        } catch {
          // Network blip — keep polling.
        }
      })();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
    // Re-run when the job id or status changes; the timer is reset then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, job?.status]);

  const limitReached =
    (signedIn === false && guestCount >= DAILY_LIMIT_GUEST) ||
    (signedIn === true && signedInCount >= DAILY_LIMIT_SIGNED_IN);

  const limitText =
    signedIn === true
      ? `${signedInCount} of ${DAILY_LIMIT_SIGNED_IN} songs used today`
      : `${guestCount} of ${DAILY_LIMIT_GUEST} songs used today on this device`;

  function buildInput(): SongGenerationInput | null {
    if (mode === "simple") {
      if (!idea.trim()) return null;
      return { mode: "simple", idea: idea.trim(), language: simpleLanguage };
    }
    const styleTags = styleTagsText
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    const tempoNumber = Number.parseInt(tempo, 10);
    const durationNumber = Number.parseInt(durationSeconds, 10);
    const seedNumber = seed.trim() === "" ? undefined : Number.parseInt(seed, 10);
    return {
      mode: "custom",
      idea: idea.trim() || title.trim() || lyrics.trim().slice(0, 80) || "Untitled song",
      title: title.trim() || undefined,
      lyrics: lyrics.trim() || undefined,
      styleTags: styleTags.length > 0 ? styleTags : undefined,
      genres: genres.length > 0 ? genres : undefined,
      instruments: instruments.length > 0 ? instruments : undefined,
      mood: mood.trim() || undefined,
      language,
      voice,
      tempo:
        tempo.trim() !== "" && Number.isFinite(tempoNumber)
          ? tempoNumber
          : undefined,
      songKey: songKey || undefined,
      durationSeconds: Number.isFinite(durationNumber) ? durationNumber : undefined,
      instrumental,
      seed: seedNumber !== undefined && Number.isFinite(seedNumber) ? seedNumber : undefined,
    };
  }

  /** Text kept when generation is unavailable, so the idea is not lost. */
  function ideaTextForSaving(): string {
    if (mode === "simple") return idea.trim();
    return [title.trim(), lyrics.trim()].filter(Boolean).join("\n") || idea.trim();
  }

  async function generateWith(input: SongGenerationInput) {
    setGenerating(true);
    setNotice(null);
    setPollNote(null);
    setDownloadNote(null);
    setJob(null);
    lastInputRef.current = input;
    try {
      const res = await fetchWithRetry("/api/songs/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => null)) as
        | (Song & { error?: string; message?: string })
        | null;
      if (!res.ok || !data || typeof data.id !== "string") {
        const err = (data ?? {}) as { error?: string; message?: string };
        if (
          res.status === 503 &&
          (err.error === "unavailable" || err.error === "service_unavailable")
        ) {
          setNotice({
            kind: "unavailable",
            message: err.message ?? "The music service is unavailable right now.",
          });
          const text = ideaTextForSaving();
          if (text) {
            saveIdea(text);
            setSavedNote("Your idea is saved below — it will be here when generation is back.");
          }
        } else if (res.status === 429) {
          setNotice({
            kind: "limit",
            message: err.message ?? "You have used today's songs. Try again tomorrow.",
          });
        } else {
          setNotice({
            kind: "error",
            message: err.message ?? "Something went wrong. Please try again.",
          });
        }
        return;
      }
      if (data.source === "local") saveSessionSong(data);
      setJob(data);
      setGuestCount(guestSongsToday());
      if (signedIn === true) setSignedInCount((prev) => prev + 1);
    } catch {
      setNotice({
        kind: "error",
        message: "Could not reach the song service. Check your connection and try again.",
      });
    } finally {
      setGenerating(false);
    }
  }

  function handleGenerate() {
    // Pasted lyrics in the idea box: move them to Custom mode
    // lyrics instead of failing with a length error.
    if (idea.trim().length > 500) {
      moveIdeaToLyrics();
      setNotice({
        kind: "info",
        message:
          "Your words are now in the lyrics box. Pick a style and press Generate — we will sing them.",
      });
      return;
    }
    const input = buildInput();
    if (!input || generating || limitReached) return;
    void generateWith(input);
  }

  function handleRetry() {
    const input = lastInputRef.current;
    if (!input || generating) return;
    void generateWith(input);
  }

  function handleSaveIdea() {
    const text = mode === "simple" ? idea.trim() : ideaTextForSaving();
    if (!text) return;
    saveIdea(text);
    setSavedNote("Saved on this device. It will be here when generation is ready.");
  }

  async function handleDownloadMp3() {
    if (!job?.audioUrl && !job?.audioPath) return;
    setDownloading(true);
    setDownloadNote(null);
    const result = await downloadMp3(job);
    if (result === "opened") {
      setDownloadNote(
        "Your browser opened the audio instead of saving it — use its menu to save the file.",
      );
    } else if (result === "failed") {
      setDownloadNote("The audio file is not available to download right now.");
    }
    setDownloading(false);
  }

  // Long or multi-line text in the idea box is almost always
  // pasted lyrics. Offer a one-tap move into Custom mode
  // instead of a dead-end length error.
  const ideaLooksLikeLyrics =
    idea.trim().length > 300 ||
    idea.split("\n").filter((line) => line.trim()).length >= 4 ||
    /\[(verse|chorus|bridge|intro|outro)/i.test(idea);

  function moveIdeaToLyrics() {
    const text = idea.trim();
    if (!text) return;
    setLyrics((prev) => (prev.trim() ? `${prev.trim()}\n\n${text}` : text));
    const firstLine =
      text
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line && !line.startsWith("[")) ?? "";
    if (!title.trim() && firstLine) setTitle(firstLine.slice(0, 80));
    setIdea("");
    setMode("custom");
    setNotice(null);
  }

  const canGenerate =
    mode === "simple"
      ? idea.trim().length > 0
      : idea.trim().length > 0 ||
        title.trim().length > 0 ||
        lyrics.trim().length > 0 ||
        instrumental;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Create a song</h1>
      <p className="mt-2 text-muted">
        Describe your song in one line, or write it your way in Custom mode. Press Generate
        and TuneCraft makes the song for you — your ideas are always saved, never lost.
      </p>

      {/* Daily limit */}
      <p className="mt-4 text-sm text-muted" role="status">
        {signedIn === true
          ? `Signed in — ${limitText}.`
          : `Guest — ${limitText}. Sign in for 5 songs a day.`}
      </p>

      <div className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
        {/* Mode toggle */}
        <div className="flex gap-2" role="group" aria-label="Creation mode">
          {(["simple", "custom"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors duration-200 ${
                mode === value
                  ? "border-violet-accent bg-violet-accent/10 text-foreground"
                  : "border-border bg-background text-muted hover:text-foreground"
              }`}
            >
              {value === "simple" ? "Simple" : "Custom"}
            </button>
          ))}
        </div>

        {mode === "simple" ? (
          <div className="mt-5">
            <label htmlFor="idea" className={labelClass}>
              Your song idea
            </label>
            <textarea
              id="idea"
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              rows={3}
              placeholder="A soft Nepali folk song about the hills at sunrise…"
              aria-describedby="idea-counter"
              className="w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent"
            />
            <p
              id="idea-counter"
              className={`mt-1 text-right text-xs ${
                idea.length > 500 ? "font-semibold text-amber-400" : "text-muted"
              }`}
            >
              {idea.length} / 500 characters
            </p>
            {ideaLooksLikeLyrics && (
              <div
                role="status"
                className="mt-2 rounded-xl border border-violet-accent/40 bg-violet-accent/10 p-4 text-sm leading-relaxed"
              >
                <p>
                  This looks like full lyrics — great, we can sing them!
                  The idea box is for one short line. Move your words into
                  the lyrics box in Custom mode and press Generate there.
                </p>
                <button
                  type="button"
                  onClick={moveIdeaToLyrics}
                  className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
                >
                  Use as lyrics in Custom mode
                </button>
              </div>
            )}
            <div className="mt-4">
              <label htmlFor="simple-language" className={labelClass}>
                Language
              </label>
              <select
                id="simple-language"
                value={simpleLanguage}
                onChange={(e) => setSimpleLanguage(e.target.value)}
                className={inputClass}
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.name}>
                    {lang.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="title" className={labelClass}>
                Title
              </label>
              <input
                id="title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Hills at Sunrise"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="lyrics" className={labelClass}>
                Lyrics — use [Intro] [Verse] [Chorus] [Bridge] [Outro] tags
              </label>
              <textarea
                id="lyrics"
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                rows={8}
                placeholder={"[Verse]\nThe hills wake up in morning light…\n\n[Chorus]\nSing with me…"}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm leading-relaxed outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent"
              />
              <Link
                href="/lyrics"
                className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-violet-accent transition-opacity duration-200 hover:opacity-80"
              >
                <PenLine className="h-4 w-4" aria-hidden />
                Write lyrics with AI
              </Link>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="custom-idea" className={labelClass}>
                Song idea (what is the song about?)
              </label>
              <input
                id="custom-idea"
                type="text"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="A joyful wedding song, everyone dancing…"
                aria-describedby="custom-idea-counter"
                className={inputClass}
              />
              <p
                id="custom-idea-counter"
                className={`mt-1 text-right text-xs ${
                  idea.length > 500 ? "font-semibold text-amber-400" : "text-muted"
                }`}
              >
                {idea.length} / 500 characters
              </p>
              {ideaLooksLikeLyrics && (
                <div
                  role="status"
                  className="mt-2 rounded-xl border border-violet-accent/40 bg-violet-accent/10 p-4 text-sm leading-relaxed"
                >
                  <p>
                    This looks like lyrics. The idea box is for one short
                    line — move your words into the lyrics box above.
                  </p>
                  <button
                    type="button"
                    onClick={moveIdeaToLyrics}
                    className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
                  >
                    Use as lyrics
                  </button>
                </div>
              )}
            </div>
            <div className="sm:col-span-2">
              <ChipGroup
                label="Genres"
                options={GENRES}
                selected={genres}
                onToggle={(value) => setGenres(toggleInList(genres, value))}
              />
            </div>
            <div className="sm:col-span-2">
              <ChipGroup
                label="Instruments"
                options={INSTRUMENTS}
                selected={instruments}
                onToggle={(value) =>
                  setInstruments(toggleInList(instruments, value))
                }
              />
            </div>
            <div className="sm:col-span-2">
              <SingleChips
                label="Mood"
                options={MOODS}
                value={mood}
                onChange={setMood}
              />
            </div>
            <div>
              <label htmlFor="style-tags" className={labelClass}>
                Extra style tags (comma-separated)
              </label>
              <input
                id="style-tags"
                type="text"
                value={styleTagsText}
                onChange={(e) => setStyleTagsText(e.target.value)}
                placeholder="folk, acoustic, hopeful"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="mood" className={labelClass}>
                Mood (or type your own)
              </label>
              <input
                id="mood"
                type="text"
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                placeholder="Hopeful, calm…"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="language" className={labelClass}>
                Language
              </label>
              <select
                id="language"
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
              <label htmlFor="voice" className={labelClass}>
                Voice
              </label>
              <select
                id="voice"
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
            <div>
              <label htmlFor="tempo" className={labelClass}>
                Tempo (BPM, empty = auto)
              </label>
              <input
                id="tempo"
                type="number"
                min={40}
                max={200}
                value={tempo}
                onChange={(e) => setTempo(e.target.value)}
                placeholder="Auto"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="song-key" className={labelClass}>
                Key
              </label>
              <select
                id="song-key"
                value={songKey}
                onChange={(e) => setSongKey(e.target.value)}
                className={inputClass}
              >
                <option value="">Auto</option>
                {KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key} major
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="duration" className={labelClass}>
                Duration
              </label>
              <select
                id="duration"
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(e.target.value)}
                className={inputClass}
              >
                {DURATIONS.map((seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds} seconds
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="seed" className={labelClass}>
                Seed (optional number)
              </label>
              <input
                id="seed"
                type="number"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                placeholder="Same seed, similar song"
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-3 sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={instrumental}
                  onChange={(e) => setInstrumental(e.target.checked)}
                  className="h-4 w-4 accent-[#7c5cff]"
                />
                Instrumental only (no vocals)
              </label>
            </div>

            {/* My Style presets (saved on this device) */}
            <div className="rounded-xl border border-border bg-background p-4 sm:col-span-2">
              <h3 className="text-sm font-semibold">My Style presets</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Save your favourite genre + instruments + mood + voice +
                language combination and apply it in one tap. These are
                style presets only — they do not clone anyone&apos;s voice.
              </p>
              {presets.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {presets.map((preset) => (
                    <span
                      key={preset.id}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 py-1 pl-3 pr-1 text-sm"
                    >
                      <button
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className="font-medium transition-opacity duration-200 hover:opacity-80"
                        aria-label={`Apply style preset ${preset.name}`}
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePreset(preset.id)}
                        aria-label={`Delete style preset ${preset.name}`}
                        className="rounded-full p-1 text-muted transition-colors duration-200 hover:text-foreground"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {suggestedPreset && (
                <button
                  type="button"
                  onClick={() => applyPreset(suggestedPreset)}
                  className="mt-3 block rounded-xl border border-violet-accent/50 bg-violet-accent/10 px-3 py-2 text-left text-sm transition-colors duration-200 hover:border-violet-accent"
                >
                  Suggested from your favourites:{" "}
                  <strong>
                    {suggestedPreset.genres.join(", ")}
                    {suggestedPreset.instruments.length
                      ? ` with ${suggestedPreset.instruments.join(", ")}`
                      : ""}
                  </strong>{" "}
                  — tap to apply
                </button>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <label htmlFor="preset-name" className="sr-only">
                  Preset name
                </label>
                <input
                  id="preset-name"
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name, e.g. My Wedding Style"
                  className="min-w-52 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  disabled={!presetName.trim()}
                  className="rounded-xl border border-border bg-surface-2 px-4 py-2 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Save current style
                </button>
              </div>
            </div>
          </div>
        )}

        {notice && (
          <div
            role="note"
            className={`mt-6 flex items-start gap-3 rounded-xl border p-4 text-sm ${
              notice.kind === "unavailable"
                ? "border-amber-400/40 bg-amber-400/10"
                : "border-border bg-surface-2"
            }`}
          >
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
            <p>
              {notice.kind === "unavailable" && <strong>Song generation is not available yet. </strong>}
              {notice.message}
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={!canGenerate || generating || limitReached}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden />
            )}
            {generating ? "Asking the music service…" : "Generate song"}
          </button>
          <button
            type="button"
            onClick={handleSaveIdea}
            disabled={mode === "simple" ? !idea.trim() : !ideaTextForSaving()}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Bookmark className="h-4 w-4" aria-hidden />
            Save this idea
          </button>
        </div>
        {limitReached && (
          <p role="status" className="mt-3 text-sm text-amber-400">
            You have used all of today&apos;s songs.{" "}
            {signedIn === false
              ? "Sign in for 5 songs a day, or try again tomorrow."
              : "Try again tomorrow."}
          </p>
        )}
        {savedNote && (
          <p role="status" className="mt-3 text-sm text-emerald-400">
            {savedNote}
          </p>
        )}
        {generating && (
          <p role="status" className="mt-3 text-sm text-muted">
            Asking the music service…
          </p>
        )}
      </div>

      {/* Job card */}
      {job && (
        <section
          aria-label="Song job"
          className="mt-6 rounded-2xl border border-border bg-surface p-5 sm:p-6"
        >
          <h2 className="font-display text-lg font-semibold">{job.title}</h2>
          <p className="mt-1 text-sm text-muted">
            {job.language}
            {job.styleTags.length > 0 ? ` · ${job.styleTags.join(", ")}` : ""}
            {job.source === "local" ? " · Saved on this device" : " · Saved to your library"}
          </p>

          {/* Real status steps */}
          <ol className="mt-5 flex flex-wrap gap-2" aria-label="Generation progress">
            {STEPS.map((step, index) => {
              const current = stepIndex(job.status);
              const done = job.status === "ready" ? index <= 3 : index < current;
              const active = job.status !== "ready" && index === current;
              return (
                <li
                  key={step}
                  aria-current={active ? "step" : undefined}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-200 ${
                    done
                      ? "bg-emerald-400/15 text-emerald-400"
                      : active
                        ? "bg-violet-accent/15 text-violet-accent"
                        : "bg-surface-2 text-muted"
                  }`}
                >
                  {step}
                </li>
              );
            })}
          </ol>
          <p role="status" className="mt-3 text-sm text-muted">
            {job.status === "queued" && "Queued — waiting for the music service…"}
            {job.status === "generating" && "Generating — the music service is making your song…"}
            {job.status === "saving" && "Saving — copying the finished song into your library…"}
            {job.status === "ready" && "Ready — your song is finished."}
            {job.status === "failed" && "This song could not be finished."}
          </p>

          {job.status === "failed" && (
            <div className="mt-4">
              <p className="text-sm text-coral-accent">
                {job.error ?? "The music service could not finish this song."}
              </p>
              <button
                type="button"
                onClick={handleRetry}
                disabled={generating}
                className="mt-3 inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RefreshCw className="h-4 w-4" aria-hidden />
                Retry with the same details
              </button>
            </div>
          )}

          {pollNote && job.status !== "ready" && job.status !== "failed" && (
            <p role="status" className="mt-3 text-sm text-muted">
              {pollNote}
            </p>
          )}

          {job.status === "ready" && (
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => playSong(job)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
              >
                <Play className="h-4 w-4" aria-hidden />
                Play
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadMp3()}
                disabled={(!job.audioUrl && !job.audioPath) || downloading}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Download className="h-4 w-4" aria-hidden />
                )}
                {downloadAudioLabel(job)}
              </button>
              <button
                type="button"
                onClick={() => downloadLyricsTxt(job)}
                disabled={!job.lyrics}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FileText className="h-4 w-4" aria-hidden />
                Download lyrics (TXT)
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

      <div className="mt-10">
        <ForYou />
      </div>

      {ideas.length > 0 && (
        <section className="mt-8" aria-label="Saved ideas">
          <h2 className="font-display text-lg font-semibold">Your saved ideas ({ideas.length})</h2>
          <ul className="mt-3 space-y-2">
            {ideas.map((saved) => (
              <li
                key={saved.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3"
              >
                <span className="flex items-start gap-3">
                  <Music className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                  <span>
                    <span className="block text-sm whitespace-pre-line">{saved.text}</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      Saved {new Date(saved.savedAt).toLocaleDateString()}
                    </span>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => deleteIdea(saved.id)}
                  aria-label={`Delete idea: ${saved.text}`}
                  className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function CreatePage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-2xl">
            <p className="text-muted">Loading…</p>
          </div>
        }
      >
        <CreateForm />
      </Suspense>
    </AppShell>
  );
}
