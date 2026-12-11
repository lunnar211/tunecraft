// "For you" song ideas, from the user's own songs and saved
// ideas on this device. With no history, popular starter ideas
// are shown and labelled honestly. Tapping a card opens Create
// with the full preset filled in.
"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Sparkles } from "lucide-react";
import { createUrlForPreset } from "@/lib/catalog";
import {
  getServerSessionSongs,
  getSessionSongs,
  subscribeSessionSongs,
} from "@/lib/sessionSongs";
import { getIdeas, getServerIdeas, subscribeIdeas } from "@/lib/savedIdeas";
import { recommendedIdeas, tasteProfile } from "@/lib/recommendations";

export function ForYou() {
  const songs = useSyncExternalStore(
    subscribeSessionSongs,
    getSessionSongs,
    getServerSessionSongs,
  );
  const ideas = useSyncExternalStore(subscribeIdeas, getIdeas, getServerIdeas);
  const profile = tasteProfile(songs, ideas);
  const { personalised, ideas: cards } = recommendedIdeas(profile);

  return (
    <section aria-label="Song ideas for you">
      <h2 className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
        <Sparkles className="h-5 w-5 text-violet-accent" aria-hidden />
        {personalised ? "For you" : "Popular starter ideas"}
      </h2>
      <p className="mt-1 text-sm text-muted">
        {personalised
          ? "Made from the styles you already love on this device. Tap one to start."
          : "New here? Tap an idea and TuneCraft fills in the style for you."}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {cards.map((card) => (
          <Link
            key={card.id}
            href={createUrlForPreset(card)}
            className="rounded-2xl border border-border bg-surface p-4 transition-colors duration-200 hover:border-violet-accent/60"
          >
            <span className="font-display font-semibold">{card.title}</span>
            <span className="mt-1 block text-sm leading-relaxed text-muted">
              {card.description}
            </span>
            <span className="mt-2 block text-xs text-muted">
              {card.genres.join(" · ")}
              {card.instruments.length
                ? ` · ${card.instruments.join(", ")}`
                : ""}{" "}
              · {card.language}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
