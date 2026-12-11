// Spotify-style browse cards: genres and moods that open
// Create prefilled, plus shortcuts to Liked Songs / Playlists.
"use client";

import Link from "next/link";
import { Heart, ListMusic } from "lucide-react";
import { GENRES, MOODS, createUrlForPreset } from "@/lib/catalog";

const CARD_GRADIENTS = [
  "linear-gradient(135deg,#7c3aed,#ec4899)",
  "linear-gradient(135deg,#0ea5e9,#22c55e)",
  "linear-gradient(135deg,#f59e0b,#ef4444)",
  "linear-gradient(135deg,#6366f1,#06b6d4)",
  "linear-gradient(135deg,#db2777,#f97316)",
  "linear-gradient(135deg,#059669,#84cc16)",
  "linear-gradient(135deg,#9333ea,#3b82f6)",
  "linear-gradient(135deg,#e11d48,#7c3aed)",
];

function gradientFor(text: string): string {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return CARD_GRADIENTS[hash % CARD_GRADIENTS.length];
}

export function BrowseCards({ compact = false }: { compact?: boolean }) {
  const genres = compact ? GENRES.slice(0, 8) : GENRES;
  const moods = compact ? MOODS.slice(0, 8) : MOODS;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          href="/liked"
          className="flex min-h-24 flex-col justify-between rounded-2xl p-4 text-white transition-opacity duration-200 hover:opacity-90"
          style={{ background: "linear-gradient(135deg,#4f46e5,#ec4899)" }}
        >
          <Heart className="h-6 w-6 fill-current" aria-hidden />
          <span className="font-display text-base font-bold">Liked Songs</span>
        </Link>
        <Link
          href="/playlists"
          className="flex min-h-24 flex-col justify-between rounded-2xl p-4 text-white transition-opacity duration-200 hover:opacity-90"
          style={{ background: "linear-gradient(135deg,#059669,#0ea5e9)" }}
        >
          <ListMusic className="h-6 w-6" aria-hidden />
          <span className="font-display text-base font-bold">Your Playlists</span>
        </Link>
        {genres.map((genre) => (
          <Link
            key={genre}
            href={createUrlForPreset({
              idea: `A ${genre.toLowerCase()} song`,
              genres: [genre],
            })}
            aria-label={`Create a ${genre} song`}
            className="flex min-h-24 items-end rounded-2xl p-4 text-white transition-opacity duration-200 hover:opacity-90"
            style={{ background: gradientFor(genre) }}
          >
            <span className="font-display text-base font-bold">{genre}</span>
          </Link>
        ))}
      </div>
      <h3 className="mt-6 font-display text-base font-semibold">Moods</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        {moods.map((mood) => (
          <Link
            key={mood}
            href={createUrlForPreset({
              idea: `A ${mood.toLowerCase()} song`,
              mood,
            })}
            aria-label={`Create a ${mood} song`}
            className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium transition-colors duration-200 hover:border-violet-accent hover:text-foreground"
          >
            {mood}
          </Link>
        ))}
      </div>
    </div>
  );
}
