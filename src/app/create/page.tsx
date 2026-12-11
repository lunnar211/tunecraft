// /create — Phase 1. The prompt from the landing page arrives
// here in the URL. Language and style fields are visible but
// clearly marked as Phase 2. There is no fake Generate button:
// an honest notice explains generation arrives in Phase 2, and
// the idea is saved to localStorage so it is not lost.
"use client";

import { Suspense, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Bookmark, Music, Sparkles, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  deleteIdea,
  getIdeas,
  getServerIdeas,
  saveIdea,
  subscribeIdeas,
} from "@/lib/savedIdeas";

function CreateForm() {
  const searchParams = useSearchParams();
  const ideas = useSyncExternalStore(subscribeIdeas, getIdeas, getServerIdeas);
  const [idea, setIdea] = useState("");
  const [savedNote, setSavedNote] = useState<string | null>(null);

  // Carry the idea over from the landing page (?idea=...).
  // Adjusting state during render is the React pattern for
  // "update state when a value changes" — no effect needed.
  const [prevParam, setPrevParam] = useState("");
  const paramIdea = searchParams.get("idea") ?? "";
  if (paramIdea !== prevParam) {
    setPrevParam(paramIdea);
    if (paramIdea) setIdea(paramIdea);
  }

  function handleSave() {
    if (!idea.trim()) return;
    saveIdea(idea);
    setSavedNote("Saved on this device. It will be here when generation is ready.");
  }

  const phase2Field =
    "w-full rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm text-muted outline-none disabled:cursor-not-allowed";

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Create a song</h1>
      <p className="mt-2 text-muted">
        Describe your song in one line. Generation arrives in Phase 2 — for now, save your idea
        so it is not lost.
      </p>

      <div className="mt-8 rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <label htmlFor="idea" className="mb-1.5 block text-sm font-medium">
          Your song idea
        </label>
        <textarea
          id="idea"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          rows={3}
          placeholder="A soft Nepali folk song about the hills at sunrise…"
          className="w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent"
        />

        {/* Phase 2 fields — visible, honestly marked, disabled. */}
        <fieldset className="mt-5 grid gap-4 sm:grid-cols-2" disabled aria-label="Options arriving in Phase 2">
          <div>
            <label htmlFor="language" className="mb-1.5 block text-sm font-medium">
              Language <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">Phase 2</span>
            </label>
            <select id="language" className={phase2Field} defaultValue="Nepali">
              <option>Nepali</option>
              <option>Hindi</option>
              <option>English</option>
            </select>
          </div>
          <div>
            <label htmlFor="style" className="mb-1.5 block text-sm font-medium">
              Style <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">Phase 2</span>
            </label>
            <select id="style" className={phase2Field} defaultValue="Folk">
              <option>Folk</option>
              <option>Pop</option>
              <option>Ballad</option>
              <option>Hip-hop</option>
            </select>
          </div>
        </fieldset>

        <div
          role="note"
          className="mt-6 flex items-start gap-3 rounded-xl border border-violet-accent/40 bg-violet-accent/10 p-4 text-sm"
        >
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-violet-accent" aria-hidden />
          <p>
            <strong>Song generation arrives in Phase 2.</strong> There is no Generate button yet
            on purpose — we will not pretend to make a song before the real generator is connected.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={!idea.trim()}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Bookmark className="h-4 w-4" aria-hidden />
          Save this idea
        </button>
        {savedNote && (
          <p role="status" className="mt-3 text-sm text-emerald-400">
            {savedNote}
          </p>
        )}
      </div>

      {ideas.length > 0 && (
        <section className="mt-8" aria-label="Saved ideas">
          <h2 className="font-display text-lg font-semibold">Your saved ideas ({ideas.length})</h2>
          <ul className="mt-3 space-y-2">
            {ideas.map((saved) => (
              <li
                key={saved.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3"
              >
                <span className="flex items-start gap-3">
                  <Music className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                  <span>
                    <span className="block text-sm">{saved.text}</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      Saved {new Date(saved.savedAt).toLocaleDateString()}
                    </span>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => deleteIdea(saved.id)}
                  aria-label={`Delete idea: ${saved.text}`}
                  className="rounded-lg p-1.5 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function CreatePage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-2xl">
            <p className="text-muted">Loading…</p>
          </div>
        }
      >
        <CreateForm />
      </Suspense>
    </AppShell>
  );
}
