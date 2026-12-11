// The landing-page prompt box. It really works: typing a song
// idea and pressing the button takes you to /create with the
// idea carried over in the URL.
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";

const EXAMPLES = [
  "A soft Nepali folk song about the hills at sunrise",
  "An upbeat Hindi pop song for a road trip with friends",
  "A slow English piano ballad about missing home",
];

export function PromptBox() {
  const router = useRouter();
  const [idea, setIdea] = useState("");

  function go() {
    const trimmed = idea.trim();
    if (!trimmed) return;
    router.push(`/create?idea=${encodeURIComponent(trimmed)}`);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="mx-auto w-full max-w-2xl"
    >
      <label htmlFor="song-idea" className="sr-only">
        Describe your song idea
      </label>
      <div className="rounded-2xl border border-border bg-surface p-2 shadow-lg shadow-black/20">
        <textarea
          id="song-idea"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go();
          }}
          rows={3}
          placeholder="Describe your song… e.g. a happy Nepali folk song about Dashain"
          className="w-full resize-none bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted"
        />
        <div className="flex items-center justify-between gap-2 px-2 pb-1">
          <p className="hidden text-xs text-muted sm:block">
            Your idea is saved — song generation arrives in Phase 2.
          </p>
          <button
            type="button"
            onClick={go}
            disabled={!idea.trim()}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" aria-hidden />
            Start creating
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => setIdea(example)}
            className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-muted transition-colors duration-200 hover:border-violet-accent hover:text-foreground"
          >
            {example}
          </button>
        ))}
      </div>
    </motion.div>
  );
}
