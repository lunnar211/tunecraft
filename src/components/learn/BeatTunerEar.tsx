// Beat Maker: a 16-step drum sequencer. Kick, snare, hat and
// clap are synthesized with WebAudio — no audio files.
// Presets include Pop, Hip-Hop, EDM, a Dohori-style rhythm and
// a Bhajan pattern. Also: Instrument Tuner (mic pitch +
// reference tones) and an Ear Training game.
"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser, Mic, Play, Shuffle, Square } from "lucide-react";
import {
  audioContext,
  detectPitch,
  midiToFrequency,
  playTone,
  type DetectedPitch,
} from "@/lib/webaudio";
import { micErrorMessage, requestMicStream } from "@/lib/mic";

// ---------------------------------------------------------------------
// Synthesized drums
// ---------------------------------------------------------------------

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

let sharedNoise: AudioBuffer | null = null;

function playDrum(kind: "kick" | "snare" | "hat" | "clap", when: number) {
  const ctx = audioContext();
  const start = ctx.currentTime + when;
  if (kind === "kick") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, start);
    osc.frequency.exponentialRampToValueAtTime(45, start + 0.12);
    gain.gain.setValueAtTime(0.9, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
    return;
  }
  if (!sharedNoise) sharedNoise = noiseBuffer(ctx);
  const source = ctx.createBufferSource();
  source.buffer = sharedNoise;
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  if (kind === "snare") {
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    gain.gain.setValueAtTime(0.6, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
  } else if (kind === "hat") {
    filter.type = "highpass";
    filter.frequency.value = 7000;
    gain.gain.setValueAtTime(0.25, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
  } else {
    filter.type = "bandpass";
    filter.frequency.value = 1200;
    gain.gain.setValueAtTime(0.5, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
  }
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
  source.stop(start + 0.3);
}

// ---------------------------------------------------------------------
// Beat Maker
// ---------------------------------------------------------------------

type DrumKind = "kick" | "snare" | "hat" | "clap";
const DRUMS: { kind: DrumKind; label: string }[] = [
  { kind: "kick", label: "Kick" },
  { kind: "snare", label: "Snare" },
  { kind: "hat", label: "Hi-hat" },
  { kind: "clap", label: "Clap" },
];
const STEPS = 16;

function pattern(rows: Partial<Record<DrumKind, number[]>>): Record<DrumKind, boolean[]> {
  const result = {} as Record<DrumKind, boolean[]>;
  for (const { kind } of DRUMS) {
    result[kind] = Array.from({ length: STEPS }, (_, i) =>
      (rows[kind] ?? []).includes(i),
    );
  }
  return result;
}

const PRESETS: Record<string, { bpm: number; rows: Record<DrumKind, boolean[]> }> = {
  Pop: {
    bpm: 112,
    rows: pattern({
      kick: [0, 8],
      snare: [4, 12],
      hat: [0, 2, 4, 6, 8, 10, 12, 14],
    }),
  },
  "Hip-Hop": {
    bpm: 86,
    rows: pattern({
      kick: [0, 7, 10],
      snare: [4, 12],
      hat: [0, 2, 4, 6, 8, 10, 12, 14, 15],
    }),
  },
  EDM: {
    bpm: 128,
    rows: pattern({
      kick: [0, 4, 8, 12],
      clap: [4, 12],
      hat: [2, 6, 10, 14],
    }),
  },
  "Dohori rhythm": {
    bpm: 100,
    rows: pattern({
      kick: [0, 6, 8, 14],
      snare: [4, 12],
      hat: [0, 3, 6, 8, 11, 14],
      clap: [4, 12],
    }),
  },
  Bhajan: {
    bpm: 76,
    rows: pattern({
      kick: [0, 8],
      hat: [0, 4, 8, 12],
      clap: [4, 12],
    }),
  },
};

export function BeatMaker() {
  const [rows, setRows] = useState(PRESETS.Pop.rows);
  const [bpm, setBpm] = useState(PRESETS.Pop.bpm);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const stepRef = useRef(0);
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    if (!playing) return;
    stepRef.current = 0;
    const tick = () => {
      const current = stepRef.current % STEPS;
      for (const { kind } of DRUMS) {
        if (rowsRef.current[kind][current]) playDrum(kind, 0);
      }
      setStep(current);
      stepRef.current += 1;
    };
    tick();
    const timer = window.setInterval(tick, (60 / bpm / 4) * 1000);
    return () => window.clearInterval(timer);
  }, [playing, bpm]);

  function toggle(kind: DrumKind, index: number) {
    setRows((prev) => ({
      ...prev,
      [kind]: prev[kind].map((on, i) => (i === index ? !on : on)),
    }));
  }

  function applyPreset(name: string) {
    const preset = PRESETS[name];
    setRows(preset.rows);
    setBpm(preset.bpm);
  }

  function randomize() {
    const density: Record<DrumKind, number> = {
      kick: 0.25,
      snare: 0.15,
      hat: 0.45,
      clap: 0.1,
    };
    const next = {} as Record<DrumKind, boolean[]>;
    for (const { kind } of DRUMS) {
      next[kind] = Array.from(
        { length: STEPS },
        () => Math.random() < density[kind],
      );
    }
    next.kick[0] = true;
    setRows(next);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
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
          {playing ? "Stop" : "Play beat"}
        </button>
        <button
          type="button"
          onClick={() => setRows(pattern({}))}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
        >
          <Eraser className="h-4 w-4" aria-hidden /> Clear
        </button>
        <button
          type="button"
          onClick={randomize}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
        >
          <Shuffle className="h-4 w-4" aria-hidden /> Random
        </button>
        <label className="flex items-center gap-2 text-sm">
          <span className="font-medium">{bpm} BPM</span>
          <input
            type="range"
            min={50}
            max={180}
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            aria-label="Beat speed in beats per minute"
            className="w-32 accent-[#7c5cff]"
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Beat presets">
        {Object.keys(PRESETS).map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => applyPreset(name)}
            className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium transition-colors duration-200 hover:border-violet-accent/60"
          >
            {name}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-2 overflow-x-auto pb-1">
        {DRUMS.map(({ kind, label }) => (
          <div key={kind} className="flex min-w-[560px] items-center gap-2">
            <span className="w-14 shrink-0 text-sm font-medium">{label}</span>
            <div className="grid flex-1 grid-cols-16 gap-1" style={{ gridTemplateColumns: "repeat(16, minmax(0,1fr))" }}>
              {rows[kind].map((on, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`${label} step ${index + 1} ${on ? "on" : "off"}`}
                  aria-pressed={on}
                  onClick={() => toggle(kind, index)}
                  className={`h-9 rounded-md border transition-colors duration-100 ${
                    on
                      ? "border-transparent bg-gradient-brand"
                      : index % 4 === 0
                        ? "border-border bg-surface-2"
                        : "border-border bg-background"
                  } ${playing && step === index ? "ring-2 ring-white/70" : ""}`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        Tap the squares to build your own beat. Each column is one small
        step; 16 steps make one bar. Try the Dohori rhythm, then change a
        few squares and hear your own groove.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------
// Instrument Tuner
// ---------------------------------------------------------------------

const TUNER_PRESETS: Record<string, { label: string; midi: number }[]> = {
  Guitar: [
    { label: "E2", midi: 40 },
    { label: "A2", midi: 45 },
    { label: "D3", midi: 50 },
    { label: "G3", midi: 55 },
    { label: "B3", midi: 59 },
    { label: "E4", midi: 64 },
  ],
  Ukulele: [
    { label: "G4", midi: 67 },
    { label: "C4", midi: 60 },
    { label: "E4", midi: 64 },
    { label: "A4", midi: 69 },
  ],
  Violin: [
    { label: "G3", midi: 55 },
    { label: "D4", midi: 62 },
    { label: "A4", midi: 69 },
    { label: "E5", midi: 76 },
  ],
  Bansuri: [
    { label: "Sa (C4)", midi: 60 },
    { label: "Re (D4)", midi: 62 },
    { label: "Ga (E4)", midi: 64 },
    { label: "Ma (F4)", midi: 65 },
    { label: "Pa (G4)", midi: 67 },
    { label: "Dha (A4)", midi: 69 },
    { label: "Ni (B4)", midi: 71 },
  ],
};

export function Tuner() {
  const [preset, setPreset] = useState("Guitar");
  const [listening, setListening] = useState(false);
  const [pitch, setPitch] = useState<DetectedPitch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  function stop() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setListening(false);
    setPitch(null);
  }

  useEffect(() => stop, []);

  async function start() {
    setError(null);
    try {
      const stream = await requestMicStream(true);
      streamRef.current = stream;
      const ctx = audioContext();
      await ctx.resume().catch(() => undefined);
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      source.connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      setListening(true);
      const tick = () => {
        analyser.getFloatTimeDomainData(buffer);
        setPitch(detectPitch(buffer, ctx.sampleRate));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      setError(
        `${micErrorMessage(err)} You can still tap the string buttons to hear the correct notes and tune by ear.`,
      );
    }
  }

  const cents = pitch?.cents ?? 0;
  const inTune = pitch !== null && Math.abs(cents) <= 10;

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tuner instrument">
        {Object.keys(TUNER_PRESETS).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={preset === name}
            onClick={() => setPreset(name)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors duration-200 ${
              preset === name
                ? "border-transparent bg-gradient-brand text-white"
                : "border-border bg-background hover:border-violet-accent/60"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">
        Tap a string to hear its correct note:
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {TUNER_PRESETS[preset].map((note) => (
          <button
            key={note.label}
            type="button"
            onClick={() => playTone(midiToFrequency(note.midi), 2)}
            aria-label={`Play ${preset} ${note.label} reference tone`}
            className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-semibold transition-colors duration-200 hover:border-violet-accent/60"
          >
            {note.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {listening ? (
          <button
            type="button"
            onClick={stop}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
          >
            <Square className="h-4 w-4" aria-hidden /> Stop microphone
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
          >
            <Mic className="h-4 w-4" aria-hidden /> Tune with microphone
          </button>
        )}
        <p role="status" className="text-sm">
          {listening ? (
            pitch ? (
              <>
                Hearing{" "}
                <strong className={inTune ? "text-emerald-400" : ""}>
                  {pitch.noteName}
                </strong>{" "}
                ({pitch.frequency.toFixed(1)} Hz)
                {inTune
                  ? " — in tune!"
                  : cents > 0
                    ? ` — ${cents} cents sharp, tune down a little`
                    : ` — ${Math.abs(cents)} cents flat, tune up a little`}
              </>
            ) : (
              "Listening… play one string clearly."
            )
          ) : (
            "Microphone is off. Nothing is recorded."
          )}
        </p>
      </div>
      {listening && (
        <div
          className="relative mt-3 h-2 rounded-full bg-surface-2"
          role="img"
          aria-label={
            pitch ? `Pitch ${cents} cents from ${pitch.noteName}` : "No pitch detected"
          }
        >
          <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-emerald-400" />
          {pitch && (
            <div
              className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                inTune ? "bg-emerald-400" : "bg-violet-accent"
              }`}
              style={{ left: `${50 + Math.max(-50, Math.min(50, cents))}%` }}
            />
          )}
        </div>
      )}
      {error && (
        <p role="status" className="mt-3 text-sm text-amber-400">
          {error}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Ear Training game
// ---------------------------------------------------------------------

const INTERVALS = [
  { name: "Unison (same note)", semitones: 0 },
  { name: "Major 2nd", semitones: 2 },
  { name: "Major 3rd", semitones: 4 },
  { name: "Perfect 4th", semitones: 5 },
  { name: "Perfect 5th", semitones: 7 },
  { name: "Major 6th", semitones: 9 },
  { name: "Octave", semitones: 12 },
];

export function EarTraining() {
  const [round, setRound] = useState<{
    base: number;
    answer: number;
    options: number[];
  } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [played, setPlayed] = useState(0);

  function playInterval(base: number, semitones: number) {
    playTone(midiToFrequency(base), 1, 0);
    playTone(midiToFrequency(base + semitones), 1.2, 0.55);
  }

  function newRound() {
    const base = 57 + Math.floor(Math.random() * 8); // A3..E4
    const answerIndex = Math.floor(Math.random() * INTERVALS.length);
    const options = new Set<number>([answerIndex]);
    while (options.size < 4) {
      options.add(Math.floor(Math.random() * INTERVALS.length));
    }
    const shuffled = [...options].sort(() => Math.random() - 0.5);
    setRound({ base, answer: answerIndex, options: shuffled });
    setPicked(null);
    playInterval(base, INTERVALS[answerIndex].semitones);
  }

  function guess(index: number) {
    if (!round || picked !== null) return;
    setPicked(index);
    setPlayed((prev) => prev + 1);
    if (index === round.answer) {
      setScore((prev) => prev + 1);
      setStreak((prev) => prev + 1);
    } else {
      setStreak(0);
    }
  }

  return (
    <div>
      <p className="text-sm leading-relaxed text-muted">
        Train your ear: two notes play one after another. How far apart
        are they? Guess the interval. Musicians use this skill to learn
        songs by listening.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={newRound}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
        >
          <Play className="h-4 w-4" aria-hidden />
          {round ? "Next question" : "Start game"}
        </button>
        {round && picked === null && (
          <button
            type="button"
            onClick={() =>
              playInterval(round.base, INTERVALS[round.answer].semitones)
            }
            className="rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground"
          >
            Hear again
          </button>
        )}
        <p role="status" className="text-sm">
          Score <strong>{score}</strong> / {played} · Streak{" "}
          <strong>{streak}</strong>
        </p>
      </div>
      {round && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {round.options.map((index) => {
            const isAnswer = index === round.answer;
            const isPicked = picked === index;
            return (
              <button
                key={index}
                type="button"
                onClick={() => guess(index)}
                disabled={picked !== null}
                className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors duration-200 ${
                  picked !== null && isAnswer
                    ? "border-emerald-400/60 bg-emerald-400/10"
                    : picked !== null && isPicked
                      ? "border-red-400/60 bg-red-400/10"
                      : "border-border bg-background hover:border-violet-accent/60"
                }`}
              >
                {INTERVALS[index].name}
                {picked !== null && isAnswer ? " ✓" : ""}
                {picked !== null && isPicked && !isAnswer ? " ✗" : ""}
              </button>
            );
          })}
        </div>
      )}
      {round && picked !== null && (
        <p role="status" className="mt-3 text-sm">
          {picked === round.answer
            ? "Correct! Your ear is getting stronger."
            : `That was a ${INTERVALS[round.answer].name}. Listen again and remember its feeling.`}
        </p>
      )}
    </div>
  );
}
