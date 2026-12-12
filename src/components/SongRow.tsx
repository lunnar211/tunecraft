// One song row used by Liked Songs, Search, Recently Played
// and playlist pages: play, heart, duration and the song menu.
"use client";

import { useSyncExternalStore } from "react";
import { Heart, Music, Play } from "lucide-react";
import type { Song } from "@/lib/ai/types";
import { usePlayer } from "@/lib/player";
import {
  getLikedSongs,
  getPlayStats,
  getServerPlayStats,
  subscribePlayStats,
  getServerLikedSongs,
  subscribeLikedSongs,
  toggleLikedSong,
} from "@/lib/listening";
import { SongMenu } from "@/components/SongMenu";

export function formatDuration(seconds: number | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function SongRow({
  song,
  queueContext,
  index,
  trailing,
}: {
  song: Song;
  queueContext: Song[];
  index: number;
  /** Extra controls (e.g. playlist reorder/remove), rendered before the menu. */
  trailing?: React.ReactNode;
}) {
  const { playQueue, currentSong, isPlaying } = usePlayer();
  const likedSongs = useSyncExternalStore(
    subscribeLikedSongs,
    getLikedSongs,
    getServerLikedSongs,
  );
  const playStats = useSyncExternalStore(
    subscribePlayStats,
    getPlayStats,
    getServerPlayStats,
  );
  const plays = playStats.find((entry) => entry.song.id === song.id)?.plays ?? 0;
  const liked = likedSongs.some((item) => item.id === song.id);
  const ready = song.status === "ready" && Boolean(song.audioUrl);
  const isCurrent = currentSong?.id === song.id;

  return (
    <li className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-3 sm:px-4">
      <button
        type="button"
        onClick={() => playQueue(queueContext, index)}
        disabled={!ready}
        aria-label={`Play ${song.title}`}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-brand text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Play className="h-4 w-4 fill-current" aria-hidden />
      </button>
      {song.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={song.coverUrl}
          loading="lazy"
          decoding="async"
          alt=""
          className="hidden h-10 w-10 shrink-0 rounded-lg object-cover sm:block"
        />
      ) : (
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted sm:flex">
          <Music className="h-5 w-5" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-sm font-semibold sm:text-base">
          {song.title}
          {isCurrent && isPlaying && (
            <span className="ml-2 rounded-full bg-violet-accent/15 px-2 py-0.5 text-xs font-medium text-violet-accent">
              Playing
            </span>
          )}
        </span>
        <span className="block truncate text-xs text-muted sm:text-sm">
          {song.language}
          {song.styleTags.length > 0 ? ` · ${song.styleTags.join(", ")}` : ""}
          {song.mood ? ` · ${song.mood}` : ""}
          {plays > 0 ? ` · ${plays} play${plays === 1 ? "" : "s"}` : ""}
        </span>
      </span>
      {song.durationSeconds ? (
        <span className="shrink-0 text-xs tabular-nums text-muted">
          {formatDuration(song.durationSeconds)}
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => toggleLikedSong(song)}
        aria-label={liked ? `Remove ${song.title} from Liked Songs` : `Add ${song.title} to Liked Songs`}
        aria-pressed={liked}
        className={`shrink-0 rounded-lg p-2 transition-colors duration-200 hover:bg-surface-2 ${
          liked ? "text-coral-accent" : "text-muted hover:text-foreground"
        }`}
      >
        <Heart className={`h-5 w-5 ${liked ? "fill-current" : ""}`} aria-hidden />
      </button>
      {trailing}
      <SongMenu song={song} queueContext={queueContext} />
    </li>
  );
}

/** Random start index for shuffle play (event-time only). */
export function randomStartIndex(length: number): number {
  return length > 0 ? Math.floor(Math.random() * length) : 0;
}
