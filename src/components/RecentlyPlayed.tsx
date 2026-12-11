// Recently Played row (Home + Library). Renders nothing until
// the user has actually played a song on this device.
"use client";

import { useSyncExternalStore } from "react";
import { History, Play, Trash2 } from "lucide-react";
import { usePlayer } from "@/lib/player";
import {
  clearRecentlyPlayed,
  getRecentlyPlayed,
  getServerRecentlyPlayed,
  subscribeRecentlyPlayed,
} from "@/lib/listening";
import { SongMenu } from "@/components/SongMenu";

export function RecentlyPlayed({ showClear = true }: { showClear?: boolean }) {
  const { playQueue } = usePlayer();
  const recent = useSyncExternalStore(
    subscribeRecentlyPlayed,
    getRecentlyPlayed,
    getServerRecentlyPlayed,
  );
  if (recent.length === 0) return null;
  const songs = recent.map((entry) => entry.song);

  return (
    <section aria-label="Recently played" className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <History className="h-5 w-5" aria-hidden /> Recently played
        </h2>
        {showClear && (
          <button
            type="button"
            onClick={clearRecentlyPlayed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted transition-colors duration-200 hover:text-foreground"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear history
          </button>
        )}
      </div>
      <ul className="mt-3 flex gap-3 overflow-x-auto pb-2">
        {recent.map((entry, index) => (
          <li
            key={`${entry.song.id}-${entry.playedAt}`}
            className="w-44 shrink-0 rounded-2xl border border-border bg-surface p-3"
          >
            <div className="flex items-start justify-between gap-1">
              <button
                type="button"
                onClick={() => playQueue(songs, index)}
                aria-label={`Play ${entry.song.title}`}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-brand text-white transition-opacity duration-200 hover:opacity-90"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden />
              </button>
              <SongMenu song={entry.song} queueContext={songs} />
            </div>
            <p className="mt-2 truncate font-display text-sm font-semibold">
              {entry.song.title}
            </p>
            <p className="truncate text-xs text-muted">
              {entry.song.language}
              {entry.song.styleTags.length > 0
                ? ` · ${entry.song.styleTags.join(", ")}`
                : ""}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
