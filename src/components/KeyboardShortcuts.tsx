// Keyboard shortcuts for the player (Spotify-style), plus a
// help dialog. Shortcuts never fire while typing in a form.
"use client";

import { useEffect, useRef, useState } from "react";
import { Keyboard, X } from "lucide-react";
import { toggleLikedSong } from "@/lib/listening";
import { usePlayer } from "@/lib/player";

const SHORTCUTS: Array<[string, string]> = [
  ["Space or K", "Play / pause"],
  ["→ / ←", "Forward / back 10 seconds"],
  ["Shift + → / ←", "Next / previous song"],
  ["L", "Like or unlike the current song"],
  ["?", "Open this shortcuts help"],
  ["Esc", "Close this help"],
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="slider"]',
    ),
  );
}

export function KeyboardShortcuts() {
  const player = usePlayer();
  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);
  const [helpOpen, setHelpOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const current = playerRef.current;
      const key = event.key;
      if (key === "?") {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }
      if (key === "Escape") {
        setHelpOpen(false);
        return;
      }
      if (!current.currentSong) return;
      if (key === " " || key.toLowerCase() === "k") {
        // Let focused buttons/links keep their normal Space action.
        if (
          key === " " &&
          event.target instanceof HTMLElement &&
          event.target.closest("button, a")
        ) {
          return;
        }
        event.preventDefault();
        current.togglePlay();
      } else if (key === "ArrowRight") {
        event.preventDefault();
        if (event.shiftKey) current.next();
        else current.seek(current.currentTime + 10);
      } else if (key === "ArrowLeft") {
        event.preventDefault();
        if (event.shiftKey) current.prev();
        else current.seek(Math.max(0, current.currentTime - 10));
      } else if (key.toLowerCase() === "l") {
        toggleLikedSong(current.currentSong);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (helpOpen) closeRef.current?.focus();
  }, [helpOpen]);

  return (
    <>
      <button
        type="button"
        onClick={() => setHelpOpen(true)}
        aria-label="Keyboard shortcuts help"
        title="Keyboard shortcuts (?)"
        className="fixed bottom-24 right-4 z-40 hidden h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-muted shadow-lg transition-colors duration-200 hover:text-foreground md:flex"
      >
        <Keyboard className="h-5 w-5" aria-hidden />
      </button>
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="presentation"
          onClick={() => setHelpOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-title"
            className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="shortcuts-title" className="font-display text-xl font-bold">
                Keyboard shortcuts
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Close keyboard shortcuts help"
                className="rounded-lg p-2 text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-foreground"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <dl className="mt-4 space-y-3">
              {SHORTCUTS.map(([keys, action]) => (
                <div key={keys} className="flex items-center justify-between gap-4">
                  <dt>
                    <kbd className="rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-sm font-semibold">
                      {keys}
                    </kbd>
                  </dt>
                  <dd className="text-right text-sm text-muted">{action}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-muted">
              Shortcuts pause automatically while you type in a text box.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
