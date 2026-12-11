// /liked — Liked Songs. Heart any song anywhere and it
// collects here. Works fully without an account; export the
// list as a file to keep or move it.
"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Download, Heart, Play, Shuffle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SongRow, randomStartIndex } from "@/components/SongRow";
import { usePlayer } from "@/lib/player";
import {
  getLikedSongs,
  getServerLikedSongs,
  subscribeLikedSongs,
} from "@/lib/listening";
import { exportPlaylistFile } from "@/lib/playlistFile";

export default function LikedPage() {
  return (
    <AppShell>
      <LikedContent />
    </AppShell>
  );
}

function LikedContent() {
  const { playQueue, shuffle, toggleShuffle } = usePlayer();
  const liked = useSyncExternalStore(
    subscribeLikedSongs,
    getLikedSongs,
    getServerLikedSongs,
  );
  const [note, setNote] = useState<string | null>(null);
  const playable = liked.filter((song) => song.status === "ready" && song.audioUrl);

  function playAll(shuffleFirst: boolean) {
    if (playable.length === 0) return;
    if (shuffleFirst && !shuffle) toggleShuffle();
    if (!shuffleFirst && shuffle) toggleShuffle();
    // Start from a random song for shuffle, first song otherwise.
    const start = shuffleFirst ? randomStartIndex(playable.length) : 0;
    playQueue(playable, start);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div
        className="rounded-3xl p-6 text-white sm:p-8"
        style={{ background: "linear-gradient(135deg,#4f46e5,#ec4899)" }}
      >
        <Heart className="h-10 w-10 fill-current" aria-hidden />
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Liked Songs
        </h1>
        <p className="mt-2 text-white/85">
          {liked.length} song{liked.length === 1 ? "" : "s"} · saved on this
          device, no account needed.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={playable.length === 0}
            onClick={() => playAll(false)}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#5b3df0] transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden /> Play all
          </button>
          <button
            type="button"
            disabled={playable.length === 0}
            onClick={() => playAll(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-white/50 px-5 py-3 text-sm font-semibold text-white transition-colors duration-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Shuffle className="h-4 w-4" aria-hidden /> Shuffle
          </button>
          <button
            type="button"
            disabled={liked.length === 0}
            onClick={() => {
              exportPlaylistFile("Liked Songs", liked, "liked-songs");
              setNote("Liked Songs saved as a file. Import it on the Playlists page to restore.");
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-white/50 px-5 py-3 text-sm font-semibold text-white transition-colors duration-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4" aria-hidden /> Save as file
          </button>
        </div>
      </div>

      {note && (
        <p role="status" className="mt-4 text-sm text-emerald-400">
          {note}
        </p>
      )}

      {liked.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-border bg-surface p-8 text-center">
          <Heart className="mx-auto h-8 w-8 text-muted" aria-hidden />
          <p className="mt-4 font-display text-lg font-semibold">
            No liked songs yet.
          </p>
          <p className="mt-2 text-sm text-muted">
            Tap the heart on any song and it will live here.
          </p>
          <Link
            href="/create"
            className="mt-5 inline-block rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
          >
            Create a song
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {liked.map((song, index) => (
            <SongRow key={song.id} song={song} queueContext={liked} index={index} />
          ))}
        </ul>
      )}
    </div>
  );
}
