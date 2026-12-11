// Bottom player bar: transport controls, seekable progress,
// loop/shuffle, and a lyrics panel. Synced highlighting only
// happens when the song actually carries LRC timestamps —
// plain lyrics are shown as plain text, never fake-synced.
"use client";

import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Heart,
  MicVocal,
  ListMusic,
  ListOrdered,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { EQ_PRESETS, usePlayer, type EqPreset, type SleepTimer } from "@/lib/player";
import {
  getLikedSongs,
  getServerLikedSongs,
  subscribeLikedSongs,
  toggleLikedSong,
} from "@/lib/listening";
import { SongMenu } from "@/components/SongMenu";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

type LrcLine = { time: number | null; text: string };

const TIME_TAG = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

/** Parse "[mm:ss.xx] text" lines. Non-timestamp lines (e.g. [Chorus]) keep time null. */
function parseLrc(lrc: string): LrcLine[] {
  const lines: LrcLine[] = [];
  for (const raw of lrc.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const matches = [...line.matchAll(TIME_TAG)];
    const text = line.replace(TIME_TAG, "").trim();
    if (text === "") continue;
    if (matches.length === 0) {
      lines.push({ time: null, text: line });
      continue;
    }
    for (const m of matches) {
      const minutes = Number(m[1]);
      const seconds = Number(m[2]);
      const frac = m[3] ? Number(m[3].padEnd(3, "0")) / 1000 : 0;
      lines.push({ time: minutes * 60 + seconds + frac, text });
    }
  }
  return lines;
}

function ProgressBar() {
  const { currentTime, duration, seek } = usePlayer();
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const seekFromEvent = (e: MouseEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seek(ratio * duration);
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
      onClick={seekFromEvent}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          seek(currentTime + 5);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          seek(currentTime - 5);
        } else if (e.key === "Home") {
          e.preventDefault();
          seek(0);
        } else if (e.key === "End") {
          e.preventDefault();
          seek(duration);
        }
      }}
      className="group relative h-5 w-full cursor-pointer"
    >
      <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-surface-2">
        <span
          className="block h-full rounded-full bg-gradient-brand transition-[width] duration-150"
          style={{ width: `${pct}%` }}
        />
      </span>
    </div>
  );
}

function LyricsPanel({ onClose }: { onClose: () => void }) {
  const { currentSong, currentTime } = usePlayer();
  const listRef = useRef<HTMLDivElement>(null);
  const [karaoke, setKaraoke] = useState(false);

  const lrcLines = useMemo(
    () => (currentSong?.lrc ? parseLrc(currentSong.lrc) : null),
    [currentSong],
  );

  // Index of the last timestamped line at or before now; -1 = none yet.
  const activeIndex = useMemo(() => {
    if (!lrcLines) return -1;
    let active = -1;
    lrcLines.forEach((line, i) => {
      if (line.time !== null && line.time <= currentTime) active = i;
    });
    return active;
  }, [lrcLines, currentTime]);

  // Keep the active line in view while the song plays.
  useEffect(() => {
    if (activeIndex < 0) return;
    const el = listRef.current?.querySelector<HTMLElement>("[data-active='true']");
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!currentSong) return null;

  return (
    <div className="border-b border-border bg-surface px-4 py-3">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-sm font-semibold">
            Lyrics — {currentSong.title}
          </h2>
          <span className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setKaraoke((prev) => !prev)}
              aria-pressed={karaoke}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors duration-200 ${
                karaoke
                  ? "border-transparent bg-gradient-brand text-white"
                  : "border-border bg-surface-2 text-muted hover:text-foreground"
              }`}
            >
              <MicVocal className="h-3.5 w-3.5" aria-hidden /> Karaoke
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close lyrics"
            className="shrink-0 rounded-lg border border-border bg-surface-2 p-1.5 text-muted transition-colors duration-200 hover:text-foreground"
          >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </span>
        </div>
        {karaoke ? (
          <div
            className="mt-2 flex min-h-40 flex-col items-center justify-center rounded-xl bg-background px-4 py-6 text-center"
            role="status"
            aria-label="Karaoke lyrics"
          >
            {lrcLines ? (
              <>
                <p className="font-display text-2xl font-bold leading-snug sm:text-3xl">
                  {activeIndex >= 0
                    ? lrcLines[activeIndex].text
                    : "♪ ♪ ♪"}
                </p>
                <p className="mt-3 text-base text-muted">
                  {lrcLines
                    .slice(activeIndex + 1)
                    .find((line) => line.time !== null)?.text ?? ""}
                </p>
              </>
            ) : (
              <>
                <p className="max-h-64 overflow-y-auto whitespace-pre-line font-display text-xl font-semibold leading-relaxed">
                  {currentSong.lyrics || "No lyrics for this song."}
                </p>
                <p className="mt-3 text-xs text-muted">
                  Synced karaoke timing is not available for this song —
                  sing along with the words above.
                </p>
              </>
            )}
          </div>
        ) : (
        <div
          ref={listRef}
          className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1 text-sm leading-relaxed"
        >
          {lrcLines ? (
            lrcLines.map((line, i) =>
              line.time === null ? (
                <p key={i} className="pt-2 text-xs font-semibold tracking-wide text-muted">
                  {line.text}
                </p>
              ) : (
                <p
                  key={i}
                  data-active={i === activeIndex ? "true" : undefined}
                  className={`rounded-md px-2 py-0.5 transition-colors duration-200 ${
                    i === activeIndex
                      ? "bg-surface-2 font-semibold text-foreground"
                      : "text-muted"
                  }`}
                >
                  {line.text}
                </p>
              ),
            )
          ) : (
            <>
              <p className="whitespace-pre-line text-foreground">{currentSong.lyrics}</p>
              <p className="pt-1 text-xs text-muted">
                Synced lyrics aren&apos;t available for this song.
              </p>
            </>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

function QueuePanel({ onClose }: { onClose: () => void }) {
  const { queue, currentIndex, isPlaying, jumpTo, removeFromQueue, moveInQueue, clearQueue } =
    usePlayer();
  return (
    <div className="border-b border-border bg-surface px-4 py-3">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">
            Up next{" "}
            <span className="font-normal text-muted">
              ({queue.length} song{queue.length === 1 ? "" : "s"})
            </span>
          </h2>
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearQueue}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-muted transition-colors duration-200 hover:text-foreground"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear queue
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close queue"
              className="rounded-lg border border-border bg-surface-2 p-1.5 text-muted transition-colors duration-200 hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </span>
        </div>
        {queue.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            The queue is empty. Use ⋯ on any song and choose &ldquo;Add to
            queue&rdquo;.
          </p>
        ) : (
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
            {queue.map((song, index) => {
              const isCurrent = index === currentIndex;
              return (
                <li
                  key={`${song.id}-${index}`}
                  className={`flex items-center gap-2 rounded-xl px-2 py-1.5 ${
                    isCurrent ? "bg-surface-2" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => jumpTo(index)}
                    aria-label={`Play ${song.title} now`}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span className="w-6 shrink-0 text-center text-xs tabular-nums text-muted">
                      {isCurrent && isPlaying ? "▶" : index + 1}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block truncate text-sm ${isCurrent ? "font-semibold" : ""}`}
                      >
                        {song.title}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {song.language}
                        {song.styleTags.length > 0
                          ? ` · ${song.styleTags.join(", ")}`
                          : ""}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveInQueue(index, -1)}
                    aria-label={`Move ${song.title} up in queue`}
                    className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={index === queue.length - 1}
                    onClick={() => moveInQueue(index, 1)}
                    aria-label={`Move ${song.title} down in queue`}
                    className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(index)}
                    aria-label={`Remove ${song.title} from queue`}
                    className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function PlayerBar() {
  const {
    currentSong,
    isPlaying,
    loop,
    shuffle,
    currentTime,
    duration,
    error,
    togglePlay,
    next,
    prev,
    toggleLoop,
    toggleShuffle,
    speed,
    setSpeed,
    abLoop,
    cycleAbLoop,
    clearAbLoop,
    queue,
    sleepTimer,
    setSleepTimer,
    eqPreset,
    setEqPreset,
    eqNote,
  } = usePlayer();
  const likedSongs = useSyncExternalStore(
    subscribeLikedSongs,
    getLikedSongs,
    getServerLikedSongs,
  );
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);

  // No song yet: the honest empty state.
  if (!currentSong) {
    return (
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
          <Music className="h-5 w-5" aria-hidden />
        </span>
        <p className="min-w-0 flex-1 truncate text-sm text-muted">
          No song playing yet — generate one on the{" "}
          <Link href="/create" className="font-medium text-foreground underline">
            Create page
          </Link>
          .
        </p>
      </div>
    );
  }

  const subtitle =
    error ?? (currentSong.styleTags.length > 0 ? currentSong.styleTags.join(" · ") : currentSong.language);

  return (
    <>
      {lyricsOpen && <LyricsPanel onClose={() => setLyricsOpen(false)} />}
      {queueOpen && <QueuePanel onClose={() => setQueueOpen(false)} />}
      <div className="mx-auto max-w-5xl px-4 pb-2 pt-1">
        <div className="flex items-center gap-3">
          <ProgressBar />
          <span className="shrink-0 text-xs tabular-nums text-muted">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>
        <div className="flex items-center gap-3 pb-1">
          {currentSong.coverUrl ? (
            // Real cover art, only when the song actually has one.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentSong.coverUrl}
              alt=""
              className="h-10 w-10 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-brand text-white">
              <Music className="h-5 w-5" aria-hidden />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{currentSong.title}</span>
            <span
              className={`block truncate text-xs ${error ? "text-coral-accent" : "text-muted"}`}
            >
              {subtitle}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label={shuffle ? "Turn shuffle off" : "Turn shuffle on"}
              aria-pressed={shuffle}
              className={`rounded-lg p-2 transition-colors duration-200 ${
                shuffle
                  ? "bg-surface-2 text-foreground"
                  : "text-muted hover:bg-surface-2 hover:text-foreground"
              }`}
            >
              <Shuffle className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous song"
              className="rounded-lg p-2 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
            >
              <SkipBack className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="rounded-full bg-gradient-brand p-2.5 text-white transition-opacity duration-200 hover:opacity-90"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5" aria-hidden />
              ) : (
                <Play className="h-5 w-5" aria-hidden />
              )}
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next song"
              className="rounded-lg p-2 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
            >
              <SkipForward className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={toggleLoop}
              aria-label={
                loop === "off"
                  ? "Turn repeat all on"
                  : loop === "all"
                    ? "Repeat this song"
                    : "Turn repeat off"
              }
              aria-pressed={loop !== "off"}
              className={`rounded-lg p-2 transition-colors duration-200 ${
                loop !== "off"
                  ? "bg-surface-2 text-foreground"
                  : "text-muted hover:bg-surface-2 hover:text-foreground"
              }`}
            >
              {loop === "one" ? (
                <Repeat1 className="h-4 w-4" aria-hidden />
              ) : (
                <Repeat className="h-4 w-4" aria-hidden />
              )}
            </button>
            <button
              type="button"
              onClick={() => setLyricsOpen((open) => !open)}
              aria-label={lyricsOpen ? "Hide lyrics" : "Show lyrics"}
              aria-pressed={lyricsOpen}
              aria-expanded={lyricsOpen}
              className={`rounded-lg p-2 transition-colors duration-200 ${
                lyricsOpen
                  ? "bg-surface-2 text-foreground"
                  : "text-muted hover:bg-surface-2 hover:text-foreground"
              }`}
            >
              {lyricsOpen ? (
                <ChevronDown className="h-4 w-4" aria-hidden />
              ) : (
                <ListMusic className="h-4 w-4" aria-hidden />
              )}
            </button>
            <button
              type="button"
              onClick={() => toggleLikedSong(currentSong)}
              aria-label={
                likedSongs.some((item) => item.id === currentSong.id)
                  ? "Remove from Liked Songs"
                  : "Add to Liked Songs"
              }
              aria-pressed={likedSongs.some((item) => item.id === currentSong.id)}
              className={`rounded-lg p-2 transition-colors duration-200 hover:bg-surface-2 ${
                likedSongs.some((item) => item.id === currentSong.id)
                  ? "text-coral-accent"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Heart
                className={`h-4 w-4 ${
                  likedSongs.some((item) => item.id === currentSong.id)
                    ? "fill-current"
                    : ""
                }`}
                aria-hidden
              />
            </button>
            <button
              type="button"
              onClick={() => setQueueOpen((open) => !open)}
              aria-label={queueOpen ? "Hide queue" : "Show queue (up next)"}
              aria-pressed={queueOpen}
              aria-expanded={queueOpen}
              className={`relative rounded-lg p-2 transition-colors duration-200 ${
                queueOpen
                  ? "bg-surface-2 text-foreground"
                  : "text-muted hover:bg-surface-2 hover:text-foreground"
              }`}
            >
              <ListOrdered className="h-4 w-4" aria-hidden />
              {queue.length > 1 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-brand px-1 text-[10px] font-bold text-white">
                  {queue.length}
                </span>
              )}
            </button>
            <SongMenu
              song={currentSong}
              queueContext={queue}
              onShowLyrics={() => setLyricsOpen(true)}
            />
          </span>
        </div>
        {/* Practice controls: speed + A-B loop */}
        <div className="flex flex-wrap items-center gap-2 pb-1">
          <label className="flex items-center gap-1.5 text-xs text-muted">
            Speed
            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-label="Playback speed"
              className="rounded-lg border border-border bg-surface-2 px-2 py-1.5 text-xs font-medium text-foreground outline-none"
            >
              {[0.5, 0.75, 1, 1.25, 1.5].map((value) => (
                <option key={value} value={value}>
                  {value}×
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={cycleAbLoop}
            aria-pressed={Boolean(abLoop)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors duration-200 ${
              abLoop
                ? "border-transparent bg-gradient-brand text-white"
                : "border-border bg-surface-2 text-muted hover:text-foreground"
            }`}
          >
            {!abLoop
              ? "A–B loop: set A"
              : abLoop.b === null
                ? `A = ${formatTime(abLoop.a)} · tap to set B`
                : `Looping ${formatTime(abLoop.a)}–${formatTime(abLoop.b)} · tap to clear`}
          </button>
          {abLoop && (
            <button
              type="button"
              onClick={clearAbLoop}
              className="rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-muted transition-colors duration-200 hover:text-foreground"
            >
              Clear loop
            </button>
          )}
          <label className="flex items-center gap-1.5 text-xs text-muted">
            Sleep
            <select
              value={sleepTimer === null ? "off" : String(sleepTimer)}
              onChange={(e) => {
                const value = e.target.value;
                setSleepTimer(
                  value === "off"
                    ? null
                    : value === "end"
                      ? ("end" as SleepTimer)
                      : Number(value),
                );
              }}
              aria-label="Sleep timer"
              className="rounded-lg border border-border bg-surface-2 px-2 py-1.5 text-xs font-medium text-foreground outline-none"
            >
              <option value="off">Off</option>
              <option value="5">5 min</option>
              <option value="10">10 min</option>
              <option value="15">15 min</option>
              <option value="30">30 min</option>
              <option value="60">60 min</option>
              <option value="end">End of song</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-muted">
            Equalizer
            <select
              value={eqPreset}
              onChange={(e) => void setEqPreset(e.target.value as EqPreset)}
              aria-label="Equalizer preset"
              className="rounded-lg border border-border bg-surface-2 px-2 py-1.5 text-xs font-medium text-foreground outline-none"
            >
              {EQ_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
          {sleepTimer !== null && (
            <span role="status" className="text-xs text-muted">
              {sleepTimer === "end"
                ? "Sleep timer: stops at end of this song."
                : `Sleep timer: stops in ${sleepTimer} min.`}
            </span>
          )}
          {eqNote && (
            <span role="status" className="text-xs text-amber-400">
              {eqNote}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
