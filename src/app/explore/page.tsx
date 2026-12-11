// Explore — a gallery of ready-made song styles and ideas.
// Every card is an original preset: tap it and Create opens
// with genre, instruments, mood, language and voice filled in.
// These are ideas to make your own song from, not other
// people's songs.
import Link from "next/link";
import { Compass, Play } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BRAND } from "@/lib/brand";
import { createUrlForPreset, EXPLORE_PRESETS } from "@/lib/catalog";
import { BrowseCards } from "@/components/BrowseCards";

export const metadata = {
  title: `Explore — ${BRAND.name}`,
  description:
    "Explore ready-made song styles — Nepali folk, dohori, lo-fi, kids songs, jazz and more. Tap a style to make your own song.",
};

export default function ExplorePage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl">
        <h1 className="flex items-center gap-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          <Compass className="h-8 w-8 text-violet-accent" aria-hidden />
          Explore styles
        </h1>
        <p className="mt-2 max-w-2xl text-muted">
          Not sure what to make? Pick a style you love. TuneCraft fills in
          the genre, instruments, mood and language — you just press
          Generate and make it yours.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {EXPLORE_PRESETS.map((preset) => (
            <article
              key={preset.id}
              className="flex flex-col rounded-2xl border border-border bg-surface p-5 transition-colors duration-200 hover:border-violet-accent/60"
            >
              <h2 className="font-display text-lg font-semibold">
                {preset.title}
              </h2>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-muted">
                {preset.description}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                {preset.genres.join(" · ")} · {preset.instruments.join(", ")}{" "}
                · {preset.mood} · {preset.language} ·{" "}
                {preset.durationSeconds}s
              </p>
              <Link
                href={createUrlForPreset(preset)}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
                aria-label={`Make a ${preset.title} song`}
              >
                <Play className="h-4 w-4" aria-hidden />
                Make this song
              </Link>
            </article>
          ))}
        </div>

        <h2 className="mt-12 font-display text-2xl font-bold tracking-tight">
          Browse genres &amp; moods
        </h2>
        <p className="mt-2 text-muted">
          Tap a genre or mood and Create opens ready for you.
        </p>
        <div className="mt-5">
          <BrowseCards />
        </div>

        <p className="mt-10 text-sm text-muted">
          Want to learn the music behind these styles?{" "}
          <Link
            href="/learn"
            className="font-medium text-violet-accent transition-opacity duration-200 hover:opacity-80"
          >
            Visit the Learn page
          </Link>{" "}
          for piano, chords, rhythm and Nepali instruments.
        </p>
      </div>
    </AppShell>
  );
}
