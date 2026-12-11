// Per-song actions in the Library: Remix this song, Fix a
// part (repaint), Share, Cover art, Add to playlist.
// Remix/fix go through POST /api/songs/remix and poll like
// other jobs; the result saves as a new song.
"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import {
  Check,
  ImagePlus,
  Link2,
  ListMusic,
  Loader2,
  Play,
  Share2,
  Shuffle,
  Wrench,
} from "lucide-react";
import { ChipGroup, SingleChips, toggleInList } from "@/components/Chips";
import { GENRES, INSTRUMENTS, LANGUAGES, MOODS, VOICES } from "@/lib/catalog";
import type { Song, SongVoice } from "@/lib/ai/types";
import { saveSessionSong, updateSessionSong } from "@/lib/sessionSongs";
import {
  outcomeFromResponse,
  QUEUED_MESSAGE,
  submitWithQueueRetry,
  type SubmitOutcome,
} from "@/lib/jobQueue";
import { downloadAudioLabel, downloadMp3 } from "@/lib/downloads";
import { isLocalImportedSong } from "@/lib/localAudio";
import { usePlayer } from "@/lib/player";
import { useSongJob } from "@/lib/useSongJob";
import { coverArtDataUrl, downloadCoverArt } from "@/lib/coverArt";
import {
  createPlaylist,
  getPlaylists,
  getServerPlaylists,
  subscribePlaylists,
  toggleSongInPlaylist,
} from "@/lib/playlists";

const inputClass =
  "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent";
const labelClass = "mb-1.5 block text-sm font-medium";
const actionButtonClass =
  "inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40";

type Panel = "remix" | "fix" | "share" | "playlist" | null;

export function SongActions({
  song,
  onLibraryChanged,
}: {
  song: Song;
  onLibraryChanged: () => void;
}) {
  const { playSong } = usePlayer();
  const lastModeRef = useRef<"cover" | "repaint">("cover");
  const { job, setJob, pollNote, setPollNote } = useSongJob({
    onRetryable: () => {
      void submit(lastModeRef.current, true);
    },
  });
  const [queued, setQueued] = useState(false);
  const cancelQueueRef = useRef(false);
  const playlists = useSyncExternalStore(
    subscribePlaylists,
    getPlaylists,
    getServerPlaylists,
  );

  const [panel, setPanel] = useState<Panel>(null);
  const [genres, setGenres] = useState<string[]>([]);
  const [instruments, setInstruments] = useState<string[]>([]);
  const [mood, setMood] = useState(song.mood || "Happy");
  const [language, setLanguage] = useState(song.language || "Nepali");
  const [voice, setVoice] = useState<SongVoice>(
    song.voice === "male" || song.voice === "duet" || song.voice === "choir"
      ? song.voice
      : "female",
  );
  const [idea, setIdea] = useState("");
  const [startSeconds, setStartSeconds] = useState("10");
  const [endSeconds, setEndSeconds] = useState("25");
  const [fixLyrics, setFixLyrics] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  const localImport = isLocalImportedSong(song);
  const ready = song.status === "ready" && Boolean(song.audioUrl) && !localImport;

  async function submit(mode: "cover" | "repaint", isResubmit = false) {
    if ((submitting && !isResubmit) || !song.audioUrl) return;
    lastModeRef.current = mode;
    setSubmitting(true);
    if (!isResubmit) {
      setNotice(null);
      setPollNote(null);
      setJob(null);
      cancelQueueRef.current = false;
    }
    const submitOnce = async (): Promise<SubmitOutcome> => {
      try {
        const res = await fetch("/api/songs/remix", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioUrl: song.audioUrl,
            mode,
            title:
              mode === "cover" ? `${song.title} (Remix)` : `${song.title} (Fixed)`,
            idea:
              idea.trim() ||
              (mode === "cover"
                ? `Remix of ${song.title} in a new style`
                : `Fix part of ${song.title}`),
            lyrics: mode === "repaint" ? fixLyrics.trim() || song.lyrics : song.lyrics,
            genres,
            instruments,
            mood,
            language,
            voice,
            startSeconds: mode === "repaint" ? Number(startSeconds) : undefined,
            endSeconds: mode === "repaint" ? Number(endSeconds) : undefined,
          }),
        });
        return await outcomeFromResponse(res);
      } catch {
        return {
          ok: false,
          busy: false,
          message: "Could not reach the song service. Check your connection.",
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
      onLibraryChanged();
    } finally {
      setSubmitting(false);
      setQueued(false);
    }
  }

  function handleCancelQueue() {
    cancelQueueRef.current = true;
    setQueued(false);
    setSubmitting(false);
    setNotice("Cancelled. Try again any time — songs are unlimited.");
  }

  const shareText = `🎵 "${song.title}" — made with TuneCraft, free AI songs in Nepali and many languages: https://tunecraft-iota.vercel.app`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  async function copyShare() {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setNotice("Copy did not work in this browser — select the text and copy it manually.");
    }
  }

  function attachCover() {
    const dataUrl = coverArtDataUrl(song);
    if (song.source === "local") {
      updateSessionSong(song.id, { coverUrl: dataUrl });
      setNotice("Cover art attached to this song in your library.");
    } else {
      downloadCoverArt(song);
      setNotice(
        "Cover art downloaded as PNG. (Attaching covers to account songs comes later.)",
      );
    }
  }

  return (
    <div className="pl-13">
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!ready}
          aria-expanded={panel === "remix"}
          onClick={() => setPanel(panel === "remix" ? null : "remix")}
          className={actionButtonClass}
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden /> Remix
        </button>
        <button
          type="button"
          disabled={!ready}
          aria-expanded={panel === "fix"}
          onClick={() => setPanel(panel === "fix" ? null : "fix")}
          className={actionButtonClass}
        >
          <Wrench className="h-3.5 w-3.5" aria-hidden /> Fix a part
        </button>
        <button
          type="button"
          aria-expanded={panel === "share"}
          onClick={() => setPanel(panel === "share" ? null : "share")}
          className={actionButtonClass}
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden /> Share
        </button>
        <button type="button" onClick={attachCover} className={actionButtonClass}>
          <ImagePlus className="h-3.5 w-3.5" aria-hidden /> Cover art
        </button>
        <button
          type="button"
          aria-expanded={panel === "playlist"}
          onClick={() => setPanel(panel === "playlist" ? null : "playlist")}
          className={actionButtonClass}
        >
          <ListMusic className="h-3.5 w-3.5" aria-hidden /> Playlist
        </button>
      </div>
      {!ready && song.status === "ready" && (
        <p className="mt-2 text-xs text-muted">
          {localImport
            ? "Remix and Fix need an online song link. Imported device files stay private in this browser, so they are not uploaded for remix."
            : "Remix and Fix need the song audio link, which this song does not have yet."}
        </p>
      )}

      {panel === "remix" && (
        <div className="mt-3 rounded-xl border border-border bg-background p-4">
          <h3 className="font-display text-sm font-semibold">
            Remix &ldquo;{song.title}&rdquo; in a new style
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Same song, new clothes — for example folk → EDM, or add new
            instruments. The remix saves as a new song.
          </p>
          <div className="mt-3 grid gap-3">
            <ChipGroup
              label="New genres"
              options={GENRES}
              selected={genres}
              onToggle={(value) => setGenres(toggleInList(genres, value))}
            />
            <ChipGroup
              label="New instruments"
              options={INSTRUMENTS}
              selected={instruments}
              onToggle={(value) =>
                setInstruments(toggleInList(instruments, value))
              }
            />
            <SingleChips label="Mood" options={MOODS} value={mood} onChange={setMood} />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`remix-language-${song.id}`} className={labelClass}>
                  Language
                </label>
                <select
                  id={`remix-language-${song.id}`}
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
                <label htmlFor={`remix-voice-${song.id}`} className={labelClass}>
                  Singer voice
                </label>
                <select
                  id={`remix-voice-${song.id}`}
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
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submit("cover")}
              className="inline-flex w-fit items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:opacity-40"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Shuffle className="h-4 w-4" aria-hidden />
              )}
              Make remix
            </button>
          </div>
        </div>
      )}

      {panel === "fix" && (
        <div className="mt-3 rounded-xl border border-border bg-background p-4">
          <h3 className="font-display text-sm font-semibold">
            Fix a part of &ldquo;{song.title}&rdquo;
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Choose the seconds to re-make (for example 10 to 25) and
            describe how that part should sound. The rest of the song
            stays. The result saves as a new song.
          </p>
          <div className="mt-3 grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`fix-start-${song.id}`} className={labelClass}>
                  Start (seconds)
                </label>
                <input
                  id={`fix-start-${song.id}`}
                  type="number"
                  min={0}
                  value={startSeconds}
                  onChange={(e) => setStartSeconds(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor={`fix-end-${song.id}`} className={labelClass}>
                  End (seconds)
                </label>
                <input
                  id={`fix-end-${song.id}`}
                  type="number"
                  min={1}
                  value={endSeconds}
                  onChange={(e) => setEndSeconds(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label htmlFor={`fix-idea-${song.id}`} className={labelClass}>
                How should this part sound?
              </label>
              <input
                id={`fix-idea-${song.id}`}
                type="text"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="Softer, with bansuri solo…"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor={`fix-lyrics-${song.id}`} className={labelClass}>
                New lyrics for this part (optional)
              </label>
              <textarea
                id={`fix-lyrics-${song.id}`}
                value={fixLyrics}
                onChange={(e) => setFixLyrics(e.target.value)}
                rows={3}
                placeholder="Leave empty to keep the song lyrics"
                className={inputClass}
              />
            </div>
            <button
              type="button"
              disabled={
                submitting ||
                !(Number(endSeconds) > Number(startSeconds)) ||
                Number(startSeconds) < 0
              }
              onClick={() => void submit("repaint")}
              className="inline-flex w-fit items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:opacity-40"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Wrench className="h-4 w-4" aria-hidden />
              )}
              Fix this part
            </button>
          </div>
        </div>
      )}

      {panel === "share" && (
        <div className="mt-3 rounded-xl border border-border bg-background p-4">
          <h3 className="font-display text-sm font-semibold">
            Share &ldquo;{song.title}&rdquo;
          </h3>
          <p className="mt-2 rounded-lg bg-surface-2 p-3 text-sm leading-relaxed">
            {shareText}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copyShare()} className={actionButtonClass}>
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <Link2 className="h-3.5 w-3.5" aria-hidden />
              )}
              {copied ? "Copied!" : "Copy share text"}
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={actionButtonClass}
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden /> Share on WhatsApp
            </a>
          </div>
          <p className="mt-2 text-xs text-muted">
            Your songs are private, so the share text links to TuneCraft —
            download the song file above to send the audio itself.
          </p>
        </div>
      )}

      {panel === "playlist" && (
        <div className="mt-3 rounded-xl border border-border bg-background p-4">
          <h3 className="font-display text-sm font-semibold">Playlists</h3>
          {playlists.length === 0 ? (
            <p className="mt-1 text-xs text-muted">
              No playlists yet. Create your first one below.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {playlists.map((playlist) => {
                const has = playlist.songIds.includes(song.id);
                return (
                  <li key={playlist.id}>
                    <button
                      type="button"
                      aria-pressed={has}
                      onClick={() => toggleSongInPlaylist(playlist.id, song.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm transition-colors duration-200 hover:text-foreground"
                    >
                      <span>
                        {playlist.name}{" "}
                        <span className="text-muted">
                          ({playlist.songIds.length} songs)
                        </span>
                      </span>
                      {has && <Check className="h-4 w-4 text-emerald-400" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-3 flex gap-2">
            <label htmlFor={`new-playlist-${song.id}`} className="sr-only">
              New playlist name
            </label>
            <input
              id={`new-playlist-${song.id}`}
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name…"
              className={inputClass}
            />
            <button
              type="button"
              disabled={!newPlaylistName.trim()}
              onClick={() => {
                const playlist = createPlaylist(newPlaylistName);
                toggleSongInPlaylist(playlist.id, song.id);
                setNewPlaylistName("");
              }}
              className="shrink-0 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:opacity-40"
            >
              Create
            </button>
          </div>
        </div>
      )}

      {notice && (
        <p role="status" className="mt-3 text-sm text-amber-400">
          {notice}
          {queued && (
            <>
              {" "}
              <button
                type="button"
                onClick={handleCancelQueue}
                className="font-semibold underline underline-offset-2"
              >
                Cancel
              </button>
            </>
          )}
        </p>
      )}

      {job && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-border bg-background p-4 text-sm"
        >
          <p>
            <strong>{job.title}</strong> —{" "}
            {job.status === "ready"
              ? "ready! It is saved in your library."
              : job.status === "failed"
                ? (job.error ?? "could not be finished.")
                : "working… the free music service is making it."}
          </p>
          {pollNote && job.status !== "ready" && job.status !== "failed" && (
            <p className="mt-1 text-muted">{pollNote}</p>
          )}
          {job.status === "ready" && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => playSong(job)}
                className={actionButtonClass}
              >
                <Play className="h-3.5 w-3.5" aria-hidden /> Play
              </button>
              <button
                type="button"
                onClick={() => void downloadMp3(job)}
                className={actionButtonClass}
              >
                {downloadAudioLabel(job)}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
