// Guest-first discovery tools inspired by modern music apps:
// import your own audio, personal radio from your library,
// real on-device listening stats, and a daily song challenge.
// No account, no fake community numbers, no uploaded files.
"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  BarChart3,
  CalendarCheck2,
  Flame,
  FolderUp,
  Loader2,
  Play,
  Radio,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Song } from "@/lib/ai/types";
import { createUrlForPreset } from "@/lib/catalog";
import {
  clearPlayStats,
  getPlayStats,
  getServerPlayStats,
  subscribePlayStats,
} from "@/lib/listening";
import {
  importedSongTitle,
  isSupportedAudioFile,
  LOCAL_AUDIO_PREFIX,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_FILES,
  readAudioDuration,
  saveLocalAudio,
} from "@/lib/localAudio";
import { usePlayer } from "@/lib/player";
import { saveSessionSong } from "@/lib/sessionSongs";
import { useAllSongs } from "@/lib/useAllSongs";

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatMinutes(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

/* ---------------- Import your own audio ---------------- */

export function ImportAudio() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function importFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setNote(null);
    const selected = [...files].slice(0, MAX_IMPORT_FILES);
    let imported = 0;
    const problems: string[] = [];
    if (files.length > MAX_IMPORT_FILES) {
      problems.push(`Only the first ${MAX_IMPORT_FILES} files were checked.`);
    }
    for (const file of selected) {
      if (!isSupportedAudioFile(file)) {
        problems.push(`${file.name}: not a supported audio file.`);
        continue;
      }
      if (file.size > MAX_IMPORT_BYTES) {
        problems.push(`${file.name}: bigger than 50 MB.`);
        continue;
      }
      try {
        const id = crypto.randomUUID();
        const duration = await readAudioDuration(file);
        await saveLocalAudio(id, file);
        const song: Song = {
          id: `imported-${id}`,
          title: importedSongTitle(file.name),
          prompt: "Imported from this device",
          lyrics: "",
          language: "Your file",
          styleTags: ["Imported"],
          mood: null,
          voice: null,
          tempo: null,
          songKey: null,
          durationSeconds: duration,
          instrumental: false,
          status: "ready",
          audioUrl: `${LOCAL_AUDIO_PREFIX}${id}`,
          audioPath: null,
          localAudioId: id,
          localFileName: file.name,
          localMimeType: file.type || null,
          coverUrl: null,
          lrc: null,
          providerTaskId: null,
          error: null,
          isFavorite: false,
          isPublic: false,
          createdAt: new Date().toISOString(),
          source: "local",
        };
        saveSessionSong(song);
        imported += 1;
      } catch {
        problems.push(`${file.name}: this browser could not store it.`);
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
    setNote(
      [
        imported > 0
          ? `Imported ${imported} song${imported === 1 ? "" : "s"} into your library. Files stay private in this browser.`
          : "No songs were imported.",
        ...problems,
      ].join(" "),
    );
  }

  return (
    <section
      aria-label="Import your own audio"
      className="mt-6 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <FolderUp className="h-5 w-5" aria-hidden /> Import your own audio
          </h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
            Add MP3, WAV, M4A, OGG, FLAC or WebM files from this device.
            They play in TuneCraft, join playlists and Liked Songs, and are
            never uploaded.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <FolderUp className="h-4 w-4" aria-hidden />
          )}
          {busy ? "Importing…" : "Choose audio files"}
        </button>
      </div>
      <label htmlFor="tunecraft-audio-import" className="sr-only">
        Choose audio files to import into your TuneCraft library
      </label>
      <input
        ref={inputRef}
        id="tunecraft-audio-import"
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm"
        multiple
        className="sr-only"
        onChange={(event) => void importFiles(event.target.files)}
      />
      {note && (
        <p role="status" className="mt-3 text-sm text-muted">
          {note}
        </p>
      )}
    </section>
  );
}

/* ---------------- Listening stats ---------------- */

export function ListeningStats() {
  const { playQueue } = usePlayer();
  const stats = useSyncExternalStore(
    subscribePlayStats,
    getPlayStats,
    getServerPlayStats,
  );
  const summary = useMemo(() => {
    const totalPlays = stats.reduce((sum, entry) => sum + entry.plays, 0);
    const totalSeconds = stats.reduce(
      (sum, entry) => sum + entry.listenedSeconds,
      0,
    );
    const top = [...stats].sort(
      (a, b) => b.plays - a.plays || b.listenedSeconds - a.listenedSeconds,
    )[0];
    const countBy = (values: string[]) => {
      const counts = new Map<string, number>();
      stats.forEach((entry) => {
        const unique = new Set(valuesFor(entry.song, values));
        unique.forEach((value) =>
          counts.set(value, (counts.get(value) ?? 0) + entry.plays),
        );
      });
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
    };
    function valuesFor(song: Song, kind: string[]) {
      if (kind[0] === "style") return song.styleTags;
      if (kind[0] === "mood") return song.mood ? [song.mood] : [];
      return [song.language];
    }
    return {
      totalPlays,
      totalSeconds,
      top,
      style: countBy(["style"]),
      mood: countBy(["mood"]),
      language: countBy(["language"]),
    };
  }, [stats]);

  if (stats.length === 0) return null;
  const topSongs = [...stats]
    .sort((a, b) => b.plays - a.plays || b.listenedSeconds - a.listenedSeconds)
    .slice(0, 5);

  return (
    <section
      aria-label="Your listening stats"
      className="mt-6 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <BarChart3 className="h-5 w-5" aria-hidden /> Your listening
        </h2>
        <button
          type="button"
          onClick={clearPlayStats}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-muted transition-colors duration-200 hover:text-foreground"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear stats
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">
        Real plays counted on this device only — no account and no fake
        community numbers.
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Plays", String(summary.totalPlays)],
          ["Time listened", formatMinutes(summary.totalSeconds)],
          ["Top style", summary.style],
          ["Top mood", summary.mood],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-surface-2 p-3">
            <dt className="text-xs font-medium text-muted">{label}</dt>
            <dd className="mt-1 truncate font-display text-lg font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-5 text-sm font-semibold">Your top songs</h3>
      <ol className="mt-2 space-y-1">
        {topSongs.map((entry, index) => (
          <li key={entry.song.id}>
            <button
              type="button"
              onClick={() =>
                playQueue(
                  topSongs.map((item) => item.song),
                  index,
                )
              }
              aria-label={`Play ${entry.song.title}, ${entry.plays} plays`}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-200 hover:bg-surface-2"
            >
              <span className="w-6 shrink-0 text-center font-display font-bold text-muted">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {entry.song.title}
                </span>
                <span className="block text-xs text-muted">
                  {entry.plays} play{entry.plays === 1 ? "" : "s"} ·{" "}
                  {formatMinutes(entry.listenedSeconds)} listened
                </span>
              </span>
              <Play className="h-4 w-4 shrink-0" aria-hidden />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------------- Personal radio ---------------- */

type Station = { label: string; detail: string; songs: Song[] };

export function RadioStations() {
  const { songs } = useAllSongs();
  const { playQueue, setLoopMode } = usePlayer();
  const stations = useMemo<Station[]>(() => {
    const ready = songs.filter((song) => song.status === "ready" && song.audioUrl);
    const groups = new Map<string, Station>();
    const add = (label: string, detail: string, song: Song) => {
      const existing = groups.get(label);
      if (existing) {
        if (!existing.songs.some((item) => item.id === song.id)) existing.songs.push(song);
      } else {
        groups.set(label, { label, detail, songs: [song] });
      }
    };
    ready.forEach((song) => {
      song.styleTags.forEach((tag) => add(`${tag} Radio`, "From your library", song));
      if (song.mood) add(`${song.mood} Radio`, "Mood station", song);
      add(`${song.language} Radio`, "Language station", song);
    });
    const result = [...groups.values()]
      .filter((station) => station.songs.length >= 2)
      .sort((a, b) => b.songs.length - a.songs.length)
      .slice(0, 6);
    if (ready.length >= 2) {
      result.unshift({
        label: "My Library Radio",
        detail: "Everything you have, shuffled",
        songs: ready,
      });
    }
    return result.slice(0, 6);
  }, [songs]);

  return (
    <section aria-label="Personal radio stations" className="mt-10">
      <h2 className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
        <Radio className="h-5 w-5 text-violet-accent" aria-hidden /> Your radio
      </h2>
      <p className="mt-1 text-sm text-muted">
        Endless shuffled stations made only from songs already in your
        library, Liked Songs and imports.
      </p>
      {stations.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-border bg-surface p-5">
          <p className="text-sm leading-relaxed text-muted">
            Create or import at least two songs and your personal radio
            stations will appear here.
          </p>
          <Link
            href="/create"
            className="mt-3 inline-block rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white"
          >
            Create a song
          </Link>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {stations.map((station) => (
            <button
              key={station.label}
              type="button"
              onClick={() => {
                setLoopMode("all");
                playQueue(shuffled(station.songs), 0);
              }}
              aria-label={`Play ${station.label}, ${station.songs.length} songs`}
              className="rounded-2xl border border-border bg-surface p-4 text-left transition-colors duration-200 hover:border-violet-accent/60"
            >
              <span className="flex items-center justify-between gap-3">
                <span className="font-display font-semibold">{station.label}</span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-brand text-white">
                  <Play className="h-4 w-4 fill-current" aria-hidden />
                </span>
              </span>
              <span className="mt-1 block text-sm text-muted">
                {station.detail} · {station.songs.length} songs · repeats
                until you stop it
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------------- Daily challenge ---------------- */

const CHALLENGES = [
  { title: "Rainy-window ballad", idea: "A soft song about rain on a window and waiting for someone you love", genres: ["Pop"], instruments: ["Piano", "Acoustic Guitar"], mood: "Romantic", language: "Nepali" },
  { title: "Village festival dance", idea: "A joyful village festival song where everyone dances in the courtyard", genres: ["Nepali Folk", "Wedding"], instruments: ["Madal", "Panche Baja", "Bansuri"], mood: "Festive", language: "Nepali" },
  { title: "Morning motivation", idea: "An uplifting song about waking early, working hard and believing in your dream", genres: ["Pop"], instruments: ["Keyboard", "Drums", "Acoustic Guitar"], mood: "Hopeful", language: "English" },
  { title: "Himalayan journey", idea: "A peaceful song about walking mountain paths under huge white peaks", genres: ["Nepali Folk"], instruments: ["Bansuri", "Tungna"], mood: "Peaceful", language: "Nepali" },
  { title: "Midnight city lights", idea: "A dreamy late-night song about city lights, memories and a long road home", genres: ["Lo-Fi", "Pop"], instruments: ["Piano", "Synth", "Bass Guitar"], mood: "Dreamy", language: "English" },
  { title: "Mother's hands", idea: "A tender song thanking a mother for her love, food and sacrifices", genres: ["Nepali Folk"], instruments: ["Sarangi", "Harmonium"], mood: "Nostalgic", language: "Nepali" },
  { title: "Dance-floor spark", idea: "A high-energy dance song about friends, lights and one unforgettable night", genres: ["EDM", "Pop"], instruments: ["Synth", "Drums"], mood: "Energetic", language: "English" },
  { title: "River-side dohori", idea: "A playful dohori duet by the river, teasing and laughing in call and response", genres: ["Dohori"], instruments: ["Madal", "Sarangi", "Bansuri"], mood: "Playful", language: "Nepali" },
  { title: "Study-focus instrumental", idea: "A calm instrumental for deep study, soft piano and gentle rain", genres: ["Lo-Fi"], instruments: ["Piano", "Bass Guitar"], mood: "Calm", language: "English" },
  { title: "Hero's return", idea: "An epic song about a hero returning home after a long brave journey", genres: ["Cinematic"], instruments: ["Strings", "Drums", "Choir"], mood: "Powerful", language: "English" },
  { title: "Monsoon romance", idea: "A romantic monsoon song with wet streets, umbrellas and first love", genres: ["Bollywood", "Pop"], instruments: ["Sitar", "Tabla", "Strings"], mood: "Romantic", language: "Hindi" },
  { title: "Kids' animal parade", idea: "A bright kids song where friendly animals march, clap and count together", genres: ["Kids Song"], instruments: ["Ukulele", "Keyboard", "Cajon"], mood: "Playful", language: "English" },
  { title: "Working abroad", idea: "A heartfelt lok pop song about missing home while working far away", genres: ["Lok Pop"], instruments: ["Madal", "Acoustic Guitar", "Bansuri"], mood: "Nostalgic", language: "Nepali" },
  { title: "Sunrise gratitude", idea: "A gentle devotional song of gratitude for a new sunrise and peaceful heart", genres: ["Devotional/Bhajan"], instruments: ["Harmonium", "Tabla", "Bansuri"], mood: "Peaceful", language: "Hindi" },
] as const;

const CHALLENGE_KEY = "tunecraft-daily-challenge";

function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function readChallengeDates(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CHALLENGE_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter(
          (value): value is string =>
            typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value),
        )
      : [];
  } catch {
    return [];
  }
}

const EMPTY_DATES: string[] = [];
let challengeCache: string[] | null = null;
const challengeListeners = new Set<() => void>();
function subscribeChallenge(listener: () => void) {
  challengeListeners.add(listener);
  return () => challengeListeners.delete(listener);
}
function getChallengeDates(): string[] {
  if (challengeCache === null) challengeCache = readChallengeDates();
  return challengeCache;
}
function getServerChallengeDates(): string[] {
  return EMPTY_DATES;
}
function writeChallengeDates(dates: string[]) {
  challengeCache = dates;
  try {
    localStorage.setItem(CHALLENGE_KEY, JSON.stringify(dates));
  } catch {
    // Streak still updates for this session.
  }
  challengeListeners.forEach((listener) => listener());
}

function challengeStreak(dates: string[]): number {
  const done = new Set(dates);
  let streak = 0;
  const cursor = new Date();
  if (!done.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (done.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

let todayCache: string | null = null;
function subscribeToday() {
  return () => undefined;
}
function getToday(): string {
  if (todayCache === null) todayCache = localDateKey();
  return todayCache;
}
function getServerToday(): string | null {
  return null;
}

export function DailyChallenge() {
  const today = useSyncExternalStore(subscribeToday, getToday, getServerToday);
  const dates = useSyncExternalStore(
    subscribeChallenge,
    getChallengeDates,
    getServerChallengeDates,
  );
  if (today === null) {
    return (
      <section
        aria-label="Today's song challenge"
        className="mt-10 rounded-3xl bg-gradient-brand p-5 text-white sm:p-6"
      >
        <p className="text-sm text-white/85">Loading today&apos;s song challenge…</p>
      </section>
    );
  }
  const todayKey: string = today;
  const dayNumber = Math.floor(
    new Date(`${today}T12:00:00`).getTime() / 86400000,
  );
  const challenge = CHALLENGES[dayNumber % CHALLENGES.length];

  const doneToday = dates.includes(today);
  const streak = challengeStreak(dates);

  function markDone() {
    writeChallengeDates([...new Set([...getChallengeDates(), todayKey])].sort());
  }

  return (
    <section
      aria-label="Today's song challenge"
      className="mt-10 overflow-hidden rounded-3xl bg-gradient-brand p-5 text-white sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white/80">
            <CalendarCheck2 className="h-4 w-4" aria-hidden /> Daily challenge
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold">{challenge.title}</h2>
          <p className="mt-2 leading-relaxed text-white/90">{challenge.idea}</p>
          <p className="mt-2 text-sm text-white/80">
            {challenge.genres.join(" · ")} · {challenge.instruments.join(", ")} ·{" "}
            {challenge.language}
          </p>
        </div>
        <div className="rounded-2xl bg-white/15 px-4 py-3 text-center" aria-label={`${streak} day challenge streak`}>
          <Flame className="mx-auto h-5 w-5" aria-hidden />
          <p className="font-display text-2xl font-bold">{streak}</p>
          <p className="text-xs text-white/80">day streak</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link
          href={createUrlForPreset({
            idea: challenge.idea,
            genres: [...challenge.genres],
            instruments: [...challenge.instruments],
            mood: challenge.mood,
            language: challenge.language,
            durationSeconds: 90,
          })}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#5b3df0] transition-opacity duration-200 hover:opacity-90"
        >
          <Sparkles className="h-4 w-4" aria-hidden /> Start today&apos;s song
        </Link>
        <button
          type="button"
          disabled={doneToday}
          onClick={markDone}
          aria-pressed={doneToday}
          className="rounded-xl border border-white/50 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-white/10 disabled:cursor-default disabled:opacity-70"
        >
          {doneToday ? "✓ Done today" : "Mark done"}
        </button>
      </div>
      <p className="mt-3 text-xs text-white/75">
        A new original prompt every day. Your streak is saved only on this
        device.
      </p>
    </section>
  );
}
