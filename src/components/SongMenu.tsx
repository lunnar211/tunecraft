// Song menu (⋯) used everywhere a song appears: play, play
// next, add to queue, like, add to playlist, download, share,
// lyrics. All actions work for guests — no account needed.
"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Check,
  Download,
  Heart,
  Link2,
  ListMusic,
  ListPlus,
  ImageDown,
  MicVocal,
  MoreHorizontal,
  Play,
  Share2,
  SkipForward,
} from "lucide-react";
import type { Song } from "@/lib/ai/types";
import { usePlayer } from "@/lib/player";
import {
  getLikedSongs,
  getServerLikedSongs,
  subscribeLikedSongs,
  toggleLikedSong,
} from "@/lib/listening";
import {
  createPlaylist,
  getPlaylists,
  getServerPlaylists,
  subscribePlaylists,
  toggleSongInPlaylist,
} from "@/lib/playlists";
import { downloadAudioLabel, downloadMp3 } from "@/lib/downloads";
import { downloadShareCard } from "@/lib/shareCard";

const itemClass =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors duration-200 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40";

export function SongMenu({
  song,
  queueContext,
  onShowLyrics,
}: {
  song: Song;
  /** List this song belongs to, for Play (keeps queue order). */
  queueContext?: Song[];
  onShowLyrics?: () => void;
}) {
  const { playSong, addToQueue, playNext } = usePlayer();
  const likedSongs = useSyncExternalStore(
    subscribeLikedSongs,
    getLikedSongs,
    getServerLikedSongs,
  );
  const playlists = useSyncExternalStore(
    subscribePlaylists,
    getPlaylists,
    getServerPlaylists,
  );
  const [open, setOpen] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const rootRef = useRef<HTMLSpanElement>(null);

  const liked = likedSongs.some((item) => item.id === song.id);
  const ready = song.status === "ready" && Boolean(song.audioUrl);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const shareText = `🎵 "${song.title}" — made with TuneCraft, free AI songs in Nepali and many languages: https://tunecraft-iota.vercel.app`;

  async function copyShare() {
    try {
      await navigator.clipboard.writeText(shareText);
      setNote("Share text copied!");
    } catch {
      setNote("Copy did not work in this browser.");
    }
  }

  return (
    <span ref={rootRef} className="relative inline-block">
      <button
        type="button"
        aria-label={`More actions for ${song.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setPlaylistOpen(false);
          setNote(null);
        }}
        className="rounded-lg p-2 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <span
          role="menu"
          aria-label={`Actions for ${song.title}`}
          className="absolute right-0 z-40 mt-1 block w-64 rounded-2xl border border-border bg-surface p-1.5 shadow-xl"
        >
          <button
            type="button"
            role="menuitem"
            disabled={!ready}
            className={itemClass}
            onClick={() => {
              playSong(song, queueContext);
              setOpen(false);
            }}
          >
            <Play className="h-4 w-4" aria-hidden /> Play
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!ready}
            className={itemClass}
            onClick={() => {
              playNext(song);
              setNote("Will play next.");
            }}
          >
            <SkipForward className="h-4 w-4" aria-hidden /> Play next
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!ready}
            className={itemClass}
            onClick={() => {
              addToQueue(song);
              setNote("Added to queue.");
            }}
          >
            <ListPlus className="h-4 w-4" aria-hidden /> Add to queue
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => {
              const nowLiked = toggleLikedSong(song);
              setNote(nowLiked ? "Added to Liked Songs." : "Removed from Liked Songs.");
            }}
          >
            <Heart
              className={`h-4 w-4 ${liked ? "fill-current text-coral-accent" : ""}`}
              aria-hidden
            />
            {liked ? "Remove from Liked Songs" : "Add to Liked Songs"}
          </button>
          <button
            type="button"
            role="menuitem"
            aria-expanded={playlistOpen}
            className={itemClass}
            onClick={() => setPlaylistOpen((value) => !value)}
          >
            <ListMusic className="h-4 w-4" aria-hidden /> Add to playlist
          </button>
          {playlistOpen && (
            <span className="block rounded-xl bg-surface-2/60 p-1.5">
              {playlists.length === 0 && (
                <span className="block px-2 py-1 text-xs text-muted">
                  No playlists yet — create one below.
                </span>
              )}
              {playlists.map((playlist) => {
                const has = playlist.songIds.includes(song.id);
                return (
                  <button
                    key={playlist.id}
                    type="button"
                    aria-pressed={has}
                    className={itemClass}
                    onClick={() => {
                      toggleSongInPlaylist(playlist.id, song.id);
                      setNote(
                        has
                          ? `Removed from "${playlist.name}".`
                          : `Added to "${playlist.name}".`,
                      );
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate">{playlist.name}</span>
                    {has && <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden />}
                  </button>
                );
              })}
              <span className="mt-1 flex gap-1.5 px-1 pb-1">
                <label htmlFor={`menu-new-playlist-${song.id}`} className="sr-only">
                  New playlist name
                </label>
                <input
                  id={`menu-new-playlist-${song.id}`}
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="New playlist…"
                  className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 py-2 text-sm outline-none focus:border-violet-accent"
                />
                <button
                  type="button"
                  disabled={!newPlaylistName.trim()}
                  className="shrink-0 rounded-lg bg-gradient-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  onClick={() => {
                    const playlist = createPlaylist(newPlaylistName);
                    toggleSongInPlaylist(playlist.id, song.id);
                    setNewPlaylistName("");
                    setNote(`Created "${playlist.name}" and added this song.`);
                  }}
                >
                  Create
                </button>
              </span>
            </span>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={!song.audioUrl && !song.audioPath}
            className={itemClass}
            onClick={() => {
              void downloadMp3(song);
              setOpen(false);
            }}
          >
            <Download className="h-4 w-4" aria-hidden /> {downloadAudioLabel(song)}
          </button>
          {onShowLyrics && song.lyrics && (
            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => {
                onShowLyrics();
                setOpen(false);
              }}
            >
              <MicVocal className="h-4 w-4" aria-hidden /> Lyrics / karaoke
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => {
              setNote(
                downloadShareCard(song)
                  ? "Share card image downloaded."
                  : "Share card could not be made in this browser.",
              );
            }}
          >
            <ImageDown className="h-4 w-4" aria-hidden /> Download share card
          </button>
          <button type="button" role="menuitem" className={itemClass} onClick={() => void copyShare()}>
            <Link2 className="h-4 w-4" aria-hidden /> Copy share text
          </button>
          <a
            role="menuitem"
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={itemClass}
          >
            <Share2 className="h-4 w-4" aria-hidden /> Share on WhatsApp
          </a>
          {note && (
            <span role="status" className="block px-3 py-2 text-xs text-emerald-400">
              {note}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
