// Learn tools: metronome (BPM + tap tempo + time signatures),
// chord finder and scale explorer. All sound is synthesized
// with WebAudio in the browser — no audio files needed.
"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { Piano } from "@/components/learn/Piano";
import {
  audioContext,
  midiToFrequency,
  midiToName,
  NOTE_NAMES,
  playTone,
} from "@/lib/webaudio";

const selectClass =
  "rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition-colors duration-200 focus:border-violet-accent";
const labelClass = "mb-1.5 block text-sm font-medium";

// ---------------------------------------------------------------------
// Metronome
// ---------------------------------------------------------------------

function click(accent: boolean) {
  const ctx = audioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = accent ? 1560 : 1040;
  const start = ctx.currentTime;
  gain.gain.setValueAtTime(accent ? 0.35 : 0.22, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.07);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + 0.09);
}

export function Metronome() {
  const [bpm, setBpm] = useState(90);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [playing, setPlaying] = useState(false);
  const [beat, setBeat] = useState(0);
  const beatRef = useRef(0);
  const tapsRef = useRef<number[]>([]);

  useEffect(() => {
    if (!playing) return;
    beatRef.current = 0;
    const tick = () => {
      const current = beatRef.current % beatsPerBar;
      click(current === 0);
      setBeat(current);
      beatRef.current += 1;
    };
    tick();
    const timer = window.setInterval(tick, (60 / bpm) * 1000);
    return () => window.clearInterval(timer);
  }, [playing, bpm, beatsPerBar]);

  function tapTempo() {
    const now = performance.now();
    const taps = [...tapsRef.current.filter((t) => now - t < 2500), now];
    tapsRef.current = taps;
    if (taps.length >= 2) {
      const intervals = taps
        .slice(1)
        .map((t, i) => t - taps[i])
        .sort((a, b) => a - b);
      const median = intervals[Math.floor(intervals.length / 2)];
      setBpm(Math.max(30, Math.min(240, Math.round(60000 / median))));
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => setPlaying((prev) => !prev)}
          aria-pressed={playing}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
        >
          {playing ? (
            <Square className="h-4 w-4" aria-hidden />
          ) : (
            <Play className="h-4 w-4" aria-hidden />
          )}
          {playing ? "Stop" : "Start"}
        </button>
        <div
          className="flex gap-2"
          role="img"
          aria-label={playing ? `Beat ${beat + 1} of ${beatsPerBar}` : "Metronome stopped"}
        >
          {Array.from({ length: beatsPerBar }, (_, i) => (
            <span
              key={i}
              className={`h-4 w-4 rounded-full transition-colors duration-100 ${
                playing && beat === i
                  ? i === 0
                    ? "bg-coral-accent"
                    : "bg-violet-accent"
                  : "bg-surface-2"
              }`}
            />
          ))}
        </div>
        <p className="font-display text-2xl font-bold" role="status">
          {bpm} <span className="text-sm font-medium text-muted">BPM</span>
        </p>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="metronome-bpm" className={labelClass}>
            Speed (beats per minute)
          </label>
          <input
            id="metronome-bpm"
            type="range"
            min={30}
            max={240}
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            className="w-full accent-[#7c5cff]"
          />
          <div className="mt-1 flex justify-between text-xs text-muted">
            <span>30 slow</span>
            <span>120 walking</span>
            <span>240 fast</span>
          </div>
        </div>
        <div>
          <label htmlFor="metronome-signature" className={labelClass}>
            Beats in a bar
          </label>
          <select
            id="metronome-signature"
            value={beatsPerBar}
            onChange={(e) => setBeatsPerBar(Number(e.target.value))}
            className={`${selectClass} w-full`}
          >
            <option value={2}>2/4 — march</option>
            <option value={3}>3/4 — waltz</option>
            <option value={4}>4/4 — most pop songs</option>
            <option value={6}>6/8 — gentle sway</option>
          </select>
        </div>
      </div>
      <button
        type="button"
        onClick={tapTempo}
        className="mt-4 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
      >
        Tap tempo — tap here in time with a song
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------
// Chord finder + scale explorer (share the piano highlight)
// ---------------------------------------------------------------------

const CHORD_TYPES: Record<string, { label: string; intervals: number[] }> = {
  major: { label: "Major (happy)", intervals: [0, 4, 7] },
  minor: { label: "Minor (sad)", intervals: [0, 3, 7] },
  "7": { label: "7 (bluesy)", intervals: [0, 4, 7, 10] },
  maj7: { label: "Major 7 (dreamy)", intervals: [0, 4, 7, 11] },
  min7: { label: "Minor 7 (smooth)", intervals: [0, 3, 7, 10] },
  dim: { label: "Diminished (tense)", intervals: [0, 3, 6] },
  aug: { label: "Augmented (strange)", intervals: [0, 4, 8] },
  sus4: { label: "Sus4 (waiting)", intervals: [0, 5, 7] },
};

const SCALES: Record<string, { label: string; intervals: number[] }> = {
  major: { label: "Major (bright)", intervals: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: "Natural minor (sad)", intervals: [0, 2, 3, 5, 7, 8, 10] },
  harmonicMinor: {
    label: "Harmonic minor (dramatic)",
    intervals: [0, 2, 3, 5, 7, 8, 11],
  },
  pentatonicMajor: {
    label: "Major pentatonic (folk)",
    intervals: [0, 2, 4, 7, 9],
  },
  pentatonicMinor: {
    label: "Minor pentatonic (rock/blues)",
    intervals: [0, 3, 5, 7, 10],
  },
  dorian: { label: "Dorian (jazzy folk)", intervals: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: {
    label: "Mixolydian (festive)",
    intervals: [0, 2, 4, 5, 7, 9, 10],
  },
};

function RootSelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        Root note
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`${selectClass} w-full`}
      >
        {NOTE_NAMES.map((name, index) => (
          <option key={name} value={index}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ChordAndScale() {
  const [root, setRoot] = useState(0); // C
  const [chordType, setChordType] = useState("major");
  const [scaleType, setScaleType] = useState("major");
  const [highlight, setHighlight] = useState<number[]>([]);

  const chord = CHORD_TYPES[chordType];
  const scale = SCALES[scaleType];
  const chordNotes = chord.intervals.map((i) => 60 + root + i);
  const scaleNotes = scale.intervals.map((i) => 60 + root + i);

  function playChord() {
    setHighlight(chordNotes);
    chordNotes.forEach((midi) => playTone(midiToFrequency(midi), 1.8));
  }

  function playScale() {
    setHighlight(scaleNotes);
    [...scaleNotes, 72 + root].forEach((midi, index) =>
      playTone(midiToFrequency(midi), 0.9, index * 0.32),
    );
  }

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-3">
        <RootSelect id="chord-root" value={root} onChange={setRoot} />
        <div>
          <label htmlFor="chord-type" className={labelClass}>
            Chord type
          </label>
          <select
            id="chord-type"
            value={chordType}
            onChange={(e) => setChordType(e.target.value)}
            className={`${selectClass} w-full`}
          >
            {Object.entries(CHORD_TYPES).map(([value, type]) => (
              <option key={value} value={value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="scale-type" className={labelClass}>
            Scale type
          </label>
          <select
            id="scale-type"
            value={scaleType}
            onChange={(e) => setScaleType(e.target.value)}
            className={`${selectClass} w-full`}
          >
            {Object.entries(SCALES).map(([value, type]) => (
              <option key={value} value={value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={playChord}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
        >
          <Play className="h-4 w-4" aria-hidden />
          Play {NOTE_NAMES[root]}
          {chordType === "major" ? "" : chordType} chord
        </button>
        <button
          type="button"
          onClick={playScale}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
        >
          <Play className="h-4 w-4" aria-hidden />
          Play {NOTE_NAMES[root]} {scale.label.split(" (")[0]} scale
        </button>
      </div>

      <p className="mt-4 text-sm" role="status">
        <strong>
          {NOTE_NAMES[root]}
          {chordType === "major" ? "" : chordType} chord:
        </strong>{" "}
        {chordNotes.map((midi) => midiToName(midi)).join(" + ")}
        <br />
        <strong>
          {NOTE_NAMES[root]} {scale.label.split(" (")[0]} scale:
        </strong>{" "}
        {scaleNotes.map((midi) => NOTE_NAMES[midi % 12]).join(" – ")}
      </p>

      <div className="mt-4">
        <Piano highlighted={highlight} rootMidi={60 + root} />
      </div>
      <p className="mt-2 text-xs text-muted">
        Coral key = root note. Violet keys = the chord or scale you just
        played. Try making a melody using only the highlighted keys.
      </p>
    </div>
  );
}
