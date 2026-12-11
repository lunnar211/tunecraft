import Link from "next/link";

// Friendly 404 — a wrong link should still land somewhere musical.
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-6xl" aria-hidden>
        🎵
      </p>
      <h1 className="mt-4 font-display text-3xl font-bold">
        This page is not in tune
      </h1>
      <p className="mt-3 text-sm text-muted">
        The page you are looking for does not exist. Your songs, playlists
        and practice are safe — head back and keep making music.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/create"
          className="rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
        >
          Create a song
        </Link>
        <Link
          href="/"
          className="rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
        >
          Go home
        </Link>
      </div>
    </main>
  );
}
