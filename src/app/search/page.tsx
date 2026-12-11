// /search — one search for your songs (library, liked,
// playlists), Explore ideas, genres and moods. Browse cards
// below when you have not typed anything yet.
"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ListMusic, Play, Search as SearchIcon } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BrowseCards } from "@/components/BrowseCards";
import { RecentlyPlayed } from "@/components/RecentlyPlayed";
import { SongRow } from "@/components/SongRow";
import { useAllSongs } from "@/lib/useAllSongs";
import { EXPLORE_PRESETS, GENRES, MOODS, createUrlForPreset } from "@/lib/catalog";
import {
  getPlaylists,
  getServerPlaylists,
  playlistCover,
  subscribePlaylists,
} from "@/lib/playlists";

export default function SearchPage() {
  return (
    <AppShell>
      <SearchContent />
    </AppShell>
  );
}

function matches(query: string, ...fields: (string | null | undefined)[]): boolean {
  return fields.some((field) => field?.toLowerCase().includes(query));
}

function SearchContent() {
  const { songs, loading } = useAllSongs();
  const playlists = useSyncExternalStore(
    subscribePlaylists,
    getPlaylists,
    getServerPlaylists,
  );
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const songResults = useMemo(() => {
    if (!q) return [];
    return songs.filter((song) =>
      matches(
        q,
        song.title,
        song.lyrics,
        song.language,
        song.mood,
        song.prompt,
        song.styleTags.join(" "),
      ),
    );
  }, [songs, q]);

  const playlistResults = useMemo(
    () => (q ? playlists.filter((playlist) => matches(q, playlist.name)) : []),
    [playlists, q],
  );
  const ideaResults = useMemo(
    () =>
      q
        ? EXPLORE_PRESETS.filter((preset) =>
            matches(
              q,
              preset.title,
              preset.description,
              preset.idea,
              preset.genres.join(" "),
              preset.instruments.join(" "),
              preset.mood,
              preset.language,
            ),
          )
        : [],
    [q],
  );
  const genreResults = q ? GENRES.filter((genre) => matches(q, genre)) : [];
  const moodResults = q ? MOODS.filter((mood) => matches(q, mood)) : [];

  const nothingFound =
    q &&
    songResults.length === 0 &&
    playlistResults.length === 0 &&
    ideaResults.length === 0 &&
    genreResults.length === 0 &&
    moodResults.length === 0;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Search
      </h1>
      <p className="mt-2 text-muted">
        Find your songs, playlists and song ideas — no account needed.
      </p>

      <label className="relative mt-6 block">
        <span className="sr-only">Search songs, playlists, genres and moods</span>
        <SearchIcon
          className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search songs, playlists, genres, moods…"
          autoFocus
          className="w-full rounded-2xl border border-border bg-surface py-4 pl-12 pr-4 text-base outline-none placeholder:text-muted focus:border-violet-accent"
        />
      </label>

      {!q && (
        <>
          <RecentlyPlayed />
          <h2 className="mt-10 font-display text-xl font-semibold">Browse</h2>
          <div className="mt-4">
            <BrowseCards />
          </div>
        </>
      )}

      {q && loading && songResults.length === 0 && (
        <p role="status" className="mt-8 text-sm text-muted">
          Searching your songs…
        </p>
      )}

      {nothingFound && !loading && (
        <div className="mt-8 rounded-2xl border border-border bg-surface p-8 text-center">
          <p className="font-display text-lg font-semibold">
            Nothing found for &ldquo;{query.trim()}&rdquo;.
          </p>
          <p className="mt-2 text-sm text-muted">
            Try another word — or create a brand-new song about it.
          </p>
          <Link
            href={createUrlForPreset({ idea: query.trim() })}
            className="mt-5 inline-block rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
          >
            Create this song
          </Link>
        </div>
      )}

      {songResults.length > 0 && (
        <section aria-label="Song results" className="mt-8">
          <h2 className="font-display text-lg font-semibold">Your songs</h2>
          <ul className="mt-3 space-y-3">
            {songResults.map((song, index) => (
              <SongRow key={song.id} song={song} queueContext={songResults} index={index} />
            ))}
          </ul>
        </section>
      )}

      {playlistResults.length > 0 && (
        <section aria-label="Playlist results" className="mt-8">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <ListMusic className="h-5 w-5" aria-hidden /> Playlists
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {playlistResults.map((playlist) => {
              const cover = playlistCover(playlist);
              return (
                <li key={playlist.id}>
                  <Link
                    href={`/playlists/${playlist.id}`}
                    className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 transition-colors duration-200 hover:border-violet-accent/60"
                  >
                    <span
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display font-bold text-white"
                      style={{ background: cover.background }}
                      aria-hidden
                    >
                      {cover.initials}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-display font-semibold">
                        {playlist.name}
                      </span>
                      <span className="block text-sm text-muted">
                        {playlist.songIds.length} songs
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {(genreResults.length > 0 || moodResults.length > 0) && (
        <section aria-label="Genre and mood results" className="mt-8">
          <h2 className="font-display text-lg font-semibold">Genres &amp; moods</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {genreResults.map((genre) => (
              <Link
                key={genre}
                href={createUrlForPreset({ idea: `A ${genre.toLowerCase()} song`, genres: [genre] })}
                className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium transition-colors duration-200 hover:border-violet-accent"
              >
                {genre}
              </Link>
            ))}
            {moodResults.map((mood) => (
              <Link
                key={mood}
                href={createUrlForPreset({ idea: `A ${mood.toLowerCase()} song`, mood })}
                className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium transition-colors duration-200 hover:border-violet-accent"
              >
                {mood}
              </Link>
            ))}
          </div>
        </section>
      )}

      {ideaResults.length > 0 && (
        <section aria-label="Song idea results" className="mt-8">
          <h2 className="font-display text-lg font-semibold">Song ideas</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {ideaResults.map((preset) => (
              <article
                key={preset.id}
                className="flex flex-col rounded-2xl border border-border bg-surface p-5"
              >
                <h3 className="font-display text-lg font-semibold">{preset.title}</h3>
                <p className="mt-1 flex-1 text-sm leading-relaxed text-muted">
                  {preset.description}
                </p>
                <p className="mt-3 text-xs text-muted">
                  {preset.genres.join(" · ")} · {preset.mood} · {preset.language}
                </p>
                <Link
                  href={createUrlForPreset(preset)}
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
                  aria-label={`Make a ${preset.title} song`}
                >
                  <Play className="h-4 w-4" aria-hidden /> Make this song
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
