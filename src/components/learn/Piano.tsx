// Playable 2-octave piano (C4–B5) with WebAudio sound.
// Works with touch, mouse and computer keys (A W S E D F T G Y
// H U J K = first octave). Highlighted notes show scales/chords.
"use client";

import { useCallback, useEffect, useState } from "react";
import { midiToFrequency, midiToName, NOTE_NAMES, playTone } from "@/lib/webaudio";

const START_MIDI = 60; // C4
const KEY_COUNT = 24; // 2 octaves
const COMPUTER_KEYS = [
  "a", "w", "s", "e", "d", "f", "t", "g", "y", "h", "u", "j",
  "k", "o", "l", "p", ";",
];

function isBlackKey(midi: number): boolean {
  return NOTE_NAMES[midi % 12].includes("#");
}

export function Piano({
  highlighted = [],
  rootMidi = null,
}: {
  /** MIDI pitch classes (0-11) or full MIDI notes to highlight. */
  highlighted?: number[];
  rootMidi?: number | null;
}) {
  const [active, setActive] = useState<number | null>(null);

  const play = useCallback((midi: number) => {
    playTone(midiToFrequency(midi), 1.6);
    setActive(midi);
    window.setTimeout(() => setActive((prev) => (prev === midi ? null : prev)), 350);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.ctrlKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      const index = COMPUTER_KEYS.indexOf(event.key.toLowerCase());
      if (index >= 0 && index < KEY_COUNT) play(START_MIDI + index);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [play]);

  const highlightedClasses = new Set(
    highlighted.map((note) => ((note % 12) + 12) % 12),
  );
  const keys = Array.from({ length: KEY_COUNT }, (_, i) => START_MIDI + i);
  const whiteKeys = keys.filter((midi) => !isBlackKey(midi));

  return (
    <div>
      <div
        className="relative flex select-none overflow-hidden rounded-xl border border-border"
        role="group"
        aria-label="Playable piano, two octaves"
      >
        {whiteKeys.map((midi) => {
          const isHighlighted = highlightedClasses.has(midi % 12);
          const isRoot =
            rootMidi !== null && midi % 12 === ((rootMidi % 12) + 12) % 12;
          return (
            <button
              key={midi}
              type="button"
              aria-label={`Play ${midiToName(midi)}`}
              onPointerDown={() => play(midi)}
              className={`relative h-36 flex-1 border-r border-border/60 last:border-r-0 sm:h-44 ${
                active === midi
                  ? "bg-violet-accent/40"
                  : isRoot
                    ? "bg-coral-accent/30"
                    : isHighlighted
                      ? "bg-violet-accent/20"
                      : "bg-white"
              }`}
            >
              <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] font-medium text-neutral-500">
                {NOTE_NAMES[midi % 12]}
              </span>
            </button>
          );
        })}
        {/* Black keys, positioned over the white keys */}
        {keys
          .filter((midi) => isBlackKey(midi))
          .map((midi) => {
            const whiteIndex = whiteKeys.filter((w) => w < midi).length;
            const leftPercent = (whiteIndex / whiteKeys.length) * 100;
            const isHighlighted = highlightedClasses.has(midi % 12);
            const isRoot =
              rootMidi !== null && midi % 12 === ((rootMidi % 12) + 12) % 12;
            return (
              <button
                key={midi}
                type="button"
                aria-label={`Play ${midiToName(midi)}`}
                onPointerDown={() => play(midi)}
                className={`absolute top-0 z-10 h-24 -translate-x-1/2 rounded-b-md sm:h-28 ${
                  active === midi
                    ? "bg-violet-accent"
                    : isRoot
                      ? "bg-coral-accent"
                      : isHighlighted
                        ? "bg-violet-accent/70"
                        : "bg-neutral-900"
                }`}
                style={{
                  left: `${leftPercent}%`,
                  width: `${(100 / whiteKeys.length) * 0.62}%`,
                }}
              />
            );
          })}
      </div>
      <p className="mt-2 text-xs text-muted">
        Tap the keys, or use your computer keyboard: A W S E D F T G Y H U
        J K plays the first octave.
      </p>
    </div>
  );
}
