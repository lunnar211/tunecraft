// Every song the user can play on this device, merged:
// device library + account songs (when signed in) + Liked
// Songs + Recently Played snapshots. Guests get everything
// local; signing in only adds account songs.
"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Song } from "@/lib/ai/types";
import {
  getServerSessionSongs,
  getSessionSongs,
  subscribeSessionSongs,
} from "@/lib/sessionSongs";
import {
  getLikedSongs,
  getRecentlyPlayed,
  getServerLikedSongs,
  getServerRecentlyPlayed,
  subscribeLikedSongs,
  subscribeRecentlyPlayed,
} from "@/lib/listening";

export function useAllSongs(): { songs: Song[]; loading: boolean } {
  const sessionSongs = useSyncExternalStore(
    subscribeSessionSongs,
    getSessionSongs,
    getServerSessionSongs,
  );
  const likedSongs = useSyncExternalStore(
    subscribeLikedSongs,
    getLikedSongs,
    getServerLikedSongs,
  );
  const recent = useSyncExternalStore(
    subscribeRecentlyPlayed,
    getRecentlyPlayed,
    getServerRecentlyPlayed,
  );
  const [dbSongs, setDbSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/songs")
      .then((res) => (res.ok ? res.json() : { songs: [] }))
      .then((body: unknown) => {
        if (cancelled) return;
        const songs = (body as { songs?: Song[] }).songs;
        setDbSongs(Array.isArray(songs) ? songs : []);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const songs = useMemo(() => {
    const byId = new Map<string, Song>();
    // Later sources win: account copy is freshest, then device,
    // then liked/recent snapshots only fill gaps.
    recent.forEach((entry) => byId.set(entry.song.id, entry.song));
    likedSongs.forEach((song) => byId.set(song.id, song));
    sessionSongs.forEach((song) => byId.set(song.id, song));
    dbSongs.forEach((song) => byId.set(song.id, song));
    return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sessionSongs, likedSongs, recent, dbSongs]);

  return { songs, loading };
}
