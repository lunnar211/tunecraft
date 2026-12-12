// Voice Coach tools: guided daily warm-up, live pitch practice
// with scoring, and a vocal range finder. Microphone pitch uses
// the shared autocorrelation detector. Everything is free and
// works without an account; scores save on this device.
"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, Play, RotateCcw, SkipForward, Square } from "lucide-react";
import {
  audioContext,
  detectPitch,
  midiToFrequency,
  midiToName,
  playTone,
  type DetectedPitch,
} from "@/lib/webaudio";
import {
  getCoachData,
  getServerCoachData,
  recordPitchSession,
  saveRange,
  subscribeCoach,
  voiceTypeEstimate,
} from "@/lib/coachData";
import { MicError, micErrorMessage, requestMicStream } from "@/lib/mic";

const buttonClass =
  "inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";
const ghostButtonClass =
  "inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40";
const inputClass =
  "rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition-colors duration-200 focus:border-violet-accent";

// --- microphone pitch hook -------------------------------------------

type MicState = "idle" | "starting" | "listening" | "denied" | "unsupported";

function useMicPitch(onPitch: (pitch: DetectedPitch | null) => void) {
  const [state, setState] = useState<MicState>("idle");
  const [message, setMessage] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const callbackRef = useRef(onPitch);
  useEffect(() => {
    callbackRef.current = onPitch;
  });

  function stop() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setState("idle");
  }

  async function start() {
    if (state === "starting" || state === "listening") return;
    setState("starting");
    setMessage("");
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
      setState("listening");
      const tick = () => {
        analyser.getFloatTimeDomainData(buffer);
        callbackRef.current(detectPitch(buffer, ctx.sampleRate));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      setMessage(micErrorMessage(err));
      setState(
        err instanceof MicError && err.kind === "unsupported"
          ? "unsupported"
          : "denied",
      );
    }
  }

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return { state, message, start, stop };
}

function MicNotice({ state, message }: { state: MicState; message?: string }) {
  if (state === "denied") {
    return (
      <p role="status" className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm">
        {message ||
          "Microphone permission was not given, so live pitch cannot listen. Allow the microphone in your settings, then press Start again."}{" "}
        Everything else on this page still works.
      </p>
    );
  }
  if (state === "unsupported") {
    return (
      <p role="status" className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm">
        {message ||
          "This browser does not support microphone listening. Try Chrome, Safari, or the TuneCraft app."}{" "}
        The warm-up and plans work without the mic.
      </p>
    );
  }
  return null;
}

// --- daily warm-up ----------------------------------------------------

type WarmStep = {
  title: string;
  instruction: string;
  seconds: number;
  kind: "breathing" | "voice" | "scale";
};

const WARMUP_STEPS: WarmStep[] = [
  {
    title: "Breathing",
    instruction:
      "Breathe in slowly as the circle grows (4 counts), hold (4), breathe out as it shrinks (6). Shoulders down, belly moves.",
    seconds: 60,
    kind: "breathing",
  },
  {
    title: "Lip trills",
    instruction:
      "Blow air through loose lips — brrr — like a motorbike. Slide the sound low to high and back, easy and relaxed.",
    seconds: 45,
    kind: "voice",
  },
  {
    title: "Humming",
    instruction:
      "Hum 'mmm' with lips closed. Feel the buzz in your nose and lips. Slide gently up and down.",
    seconds: 45,
    kind: "voice",
  },
  {
    title: "Scale slides — Sa Re Ga Ma Pa",
    instruction:
      "Sing Sa Re Ga Ma Pa, then back down Pa Ma Ga Re Sa. Follow the guide tones. Keep it light, not loud.",
    seconds: 60,
    kind: "scale",
  },
  {
    title: "Full scale — Sa to Sa",
    instruction:
      "Sing the full scale Sa Re Ga Ma Pa Dha Ni Sa and back down. Smooth like stairs, no pushing on high notes.",
    seconds: 60,
    kind: "scale",
  },
  {
    title: "Cool down",
    instruction:
      "Hum softly, sliding from high to low. Drink some water. Your voice is ready.",
    seconds: 30,
    kind: "voice",
  },
];

const SCALE_MIDIS = [60, 62, 64, 65, 67, 69, 71, 72];

export function WarmUp() {
  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [breathPhase, setBreathPhase] = useState<"in" | "hold" | "out">("in");
  const timerRef = useRef<number>(0);

  const step = stepIndex !== null ? WARMUP_STEPS[stepIndex] : null;
  const finished = stepIndex !== null && stepIndex >= WARMUP_STEPS.length;

  function clearTimer() {
    window.clearInterval(timerRef.current);
  }

  function runStep(index: number) {
    clearTimer();
    if (index >= WARMUP_STEPS.length) {
      setStepIndex(index);
      return;
    }
    const current = WARMUP_STEPS[index];
    setStepIndex(index);
    setSecondsLeft(current.seconds);
    if (current.kind === "scale") {
      const notes =
        index === 3
          ? [...SCALE_MIDIS.slice(0, 5), ...SCALE_MIDIS.slice(0, 4).reverse()]
          : [...SCALE_MIDIS, ...SCALE_MIDIS.slice(0, 7).reverse()];
      notes.forEach((midi, i) =>
        playTone(midiToFrequency(midi), 0.9, i * 0.85),
      );
    }
    let left = current.seconds;
    timerRef.current = window.setInterval(() => {
      left -= 1;
      setSecondsLeft(left);
      if (current.kind === "breathing") {
        const cycle = (current.seconds - left) % 14;
        setBreathPhase(cycle < 4 ? "in" : cycle < 8 ? "hold" : "out");
      }
      if (left <= 0) runStep(index + 1);
    }, 1000);
  }

  function stopAll() {
    clearTimer();
    setStepIndex(null);
    setSecondsLeft(0);
  }

  useEffect(() => clearTimer, []);

  return (
    <div>
      {stepIndex === null && (
        <>
          <p className="text-sm leading-relaxed text-muted">
            A gentle 5-minute routine for every day: breathing, lip
            trills, humming and scale slides. Never push — warm-up
            should feel easy.
          </p>
          <button
            type="button"
            onClick={() => runStep(0)}
            className={`${buttonClass} mt-4`}
          >
            <Play className="h-4 w-4" aria-hidden /> Start warm-up
          </button>
        </>
      )}
      {finished && (
        <>
          <p role="status" className="text-sm font-medium text-emerald-400">
            Warm-up complete. Your voice is ready — try the pitch
            practice below, or sing a song.
          </p>
          <button
            type="button"
            onClick={() => runStep(0)}
            className={`${ghostButtonClass} mt-4`}
          >
            <RotateCcw className="h-4 w-4" aria-hidden /> Do it again
          </button>
        </>
      )}
      {step && !finished && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Step {(stepIndex ?? 0) + 1} of {WARMUP_STEPS.length} ·{" "}
            {secondsLeft}s left
          </p>
          <h3 className="mt-1 font-display text-lg font-semibold">
            {step.title}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {step.instruction}
          </p>
          {step.kind === "breathing" && (
            <div className="mt-5 flex flex-col items-center" aria-hidden>
              <div
                className="rounded-full bg-gradient-brand transition-all ease-in-out"
                style={{
                  width: breathPhase === "out" ? 70 : 150,
                  height: breathPhase === "out" ? 70 : 150,
                  transitionDuration:
                    breathPhase === "in"
                      ? "4000ms"
                      : breathPhase === "hold"
                        ? "4000ms"
                        : "6000ms",
                  opacity: 0.85,
                }}
              />
              <p className="mt-3 text-sm font-semibold capitalize">
                {breathPhase === "in"
                  ? "Breathe in…"
                  : breathPhase === "hold"
                    ? "Hold…"
                    : "Breathe out…"}
              </p>
            </div>
          )}
          <div
            className="mt-5 h-2 overflow-hidden rounded-full bg-surface-2"
            role="progressbar"
            aria-valuenow={Math.round(
              ((step.seconds - secondsLeft) / step.seconds) * 100,
            )}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Warm-up step progress"
          >
            <div
              className="h-full bg-gradient-brand transition-all duration-1000"
              style={{
                width: `${((step.seconds - secondsLeft) / step.seconds) * 100}%`,
              }}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => runStep((stepIndex ?? 0) + 1)}
              className={ghostButtonClass}
            >
              <SkipForward className="h-4 w-4" aria-hidden /> Next step
            </button>
            <button type="button" onClick={stopAll} className={ghostButtonClass}>
              <Square className="h-4 w-4" aria-hidden /> Stop
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// --- live pitch practice ----------------------------------------------

const SARGAM = ["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni", "Sa′"];
const WESTERN = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Ti", "Do′"];
const SCALE_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12];
const BASE_NOTES = [
  { label: "A3 (low)", midi: 57 },
  { label: "C4 (middle)", midi: 60 },
  { label: "D4", midi: 62 },
  { label: "E4 (high)", midi: 64 },
];
const HOLD_MS = 1200;
const IN_TUNE_CENTS = 35;

export function PitchPractice() {
  const [system, setSystem] = useState<"sargam" | "western">("sargam");
  const [baseMidi, setBaseMidi] = useState(60);
  const [targetIndex, setTargetIndex] = useState(0);
  const [live, setLive] = useState<DetectedPitch | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [done, setDone] = useState(false);

  const samplesRef = useRef<{ total: number; inTune: number }>({
    total: 0,
    inTune: 0,
  });
  const holdStartRef = useRef<number | null>(null);
  const historyRef = useRef<{ t: number; midi: number }[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRef = useRef(0);
  const baseRef = useRef(baseMidi);
  useEffect(() => {
    baseRef.current = baseMidi;
  }, [baseMidi]);

  const labels = system === "sargam" ? SARGAM : WESTERN;
  const targetMidi = baseMidi + SCALE_OFFSETS[targetIndex];

  function drawLine() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const now = Date.now();
    const windowMs = 6000;
    const target = baseRef.current + SCALE_OFFSETS[targetRef.current];
    const yFor = (midi: number) =>
      height / 2 - (midi - target) * (height / 14);
    // Target line.
    ctx.strokeStyle = "rgba(52, 211, 153, 0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, yFor(target));
    ctx.lineTo(width, yFor(target));
    ctx.stroke();
    // Live pitch line.
    const points = historyRef.current.filter((p) => now - p.t < windowMs);
    historyRef.current = points;
    if (points.length > 1) {
      ctx.strokeStyle = "rgba(167, 139, 250, 0.95)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      points.forEach((point, i) => {
        const x = width - ((now - point.t) / windowMs) * width;
        const y = Math.max(4, Math.min(height - 4, yFor(point.midi)));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }

  const mic = useMicPitch((pitch) => {
    setLive(pitch);
    if (!pitch) {
      holdStartRef.current = null;
      drawLine();
      return;
    }
    const exactMidi = pitch.midi + pitch.cents / 100;
    historyRef.current.push({ t: Date.now(), midi: exactMidi });
    drawLine();
    const target = baseRef.current + SCALE_OFFSETS[targetRef.current];
    const centsOff = Math.abs((exactMidi - target) * 100);
    samplesRef.current.total += 1;
    if (centsOff <= IN_TUNE_CENTS) {
      samplesRef.current.inTune += 1;
      if (holdStartRef.current === null) {
        holdStartRef.current = Date.now();
      } else if (Date.now() - holdStartRef.current >= HOLD_MS) {
        // Note held in tune: advance.
        holdStartRef.current = null;
        setStreak((prev) => {
          const next = prev + 1;
          setBestStreak((best) => Math.max(best, next));
          return next;
        });
        const nextIndex = targetRef.current + 1;
        if (nextIndex >= SCALE_OFFSETS.length) {
          finishSession();
        } else {
          targetRef.current = nextIndex;
          setTargetIndex(nextIndex);
          playTone(
            midiToFrequency(baseRef.current + SCALE_OFFSETS[nextIndex]),
            0.9,
          );
        }
      }
    } else {
      holdStartRef.current = null;
      if (centsOff > 100) setStreak(0);
    }
  });

  function finishSession() {
    mic.stop();
    const { total, inTune } = samplesRef.current;
    const finalScore =
      total > 0 ? Math.round((inTune / total) * 100) : 0;
    setScore(finalScore);
    setDone(true);
    recordPitchSession(finalScore, bestStreak);
  }

  function startSession() {
    samplesRef.current = { total: 0, inTune: 0 };
    historyRef.current = [];
    holdStartRef.current = null;
    targetRef.current = 0;
    setTargetIndex(0);
    setStreak(0);
    setBestStreak(0);
    setScore(null);
    setDone(false);
    playTone(midiToFrequency(baseMidi), 0.9);
    void mic.start();
  }

  const centsOff = live
    ? Math.round((live.midi + live.cents / 100 - targetMidi) * 100)
    : null;
  const inTune = centsOff !== null && Math.abs(centsOff) <= IN_TUNE_CENTS;

  return (
    <div>
      <p className="text-sm leading-relaxed text-muted">
        Sing each note and hold it steady. The green line is your
        target note; the purple line is your voice. Hold a note in
        tune to move to the next one.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Notes</span>
          <select
            value={system}
            onChange={(e) =>
              setSystem(e.target.value as "sargam" | "western")
            }
            className={inputClass}
            aria-label="Note name system"
          >
            <option value="sargam">Sa Re Ga Ma (sargam)</option>
            <option value="western">Do Re Mi (Western)</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Start note</span>
          <select
            value={baseMidi}
            onChange={(e) => setBaseMidi(Number(e.target.value))}
            className={inputClass}
            aria-label="Starting note"
          >
            {BASE_NOTES.map((note) => (
              <option key={note.midi} value={note.midi}>
                {note.label}
              </option>
            ))}
          </select>
        </label>
        {mic.state !== "listening" ? (
          <button
            type="button"
            onClick={startSession}
            disabled={mic.state === "starting"}
            className={buttonClass}
          >
            <Mic className="h-4 w-4" aria-hidden />{" "}
            {mic.state === "starting"
              ? "Waiting for mic permission…"
              : "Start singing"}
          </button>
        ) : (
          <button type="button" onClick={finishSession} className={ghostButtonClass}>
            <Square className="h-4 w-4" aria-hidden /> Finish session
          </button>
        )}
      </div>

      <MicNotice state={mic.state} message={mic.message} />

      <div className="mt-5 flex flex-wrap gap-2" aria-label="Scale progress">
        {labels.map((label, i) => (
          <span
            key={label}
            aria-current={i === targetIndex ? "step" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
              i < targetIndex || done
                ? "bg-emerald-400/15 text-emerald-400"
                : i === targetIndex
                  ? "bg-violet-accent/15 text-violet-accent"
                  : "bg-surface-2 text-muted"
            }`}
          >
            {label}
          </span>
        ))}
      </div>

      <canvas
        ref={canvasRef}
        width={640}
        height={180}
        className="mt-4 w-full rounded-xl border border-border bg-background"
        aria-label="Live pitch graph. Green line is the target note, purple line is your voice."
        role="img"
      />

      <p role="status" className="mt-3 text-sm">
        {mic.state === "listening" ? (
          live ? (
            <>
              You are singing <strong>{live.noteName}</strong> — target{" "}
              <strong>
                {labels[targetIndex]} ({midiToName(targetMidi)})
              </strong>
              .{" "}
              {inTune ? (
                <span className="font-semibold text-emerald-400">
                  In tune — hold it…
                </span>
              ) : centsOff !== null && centsOff > 0 ? (
                "A little high — slide down."
              ) : (
                "A little low — slide up."
              )}{" "}
              Streak: {streak}
            </>
          ) : (
            `Listening… sing ${labels[targetIndex]} (${midiToName(targetMidi)}).`
          )
        ) : done && score !== null ? (
          <>
            Session score: <strong>{score}/100</strong>. Best streak:{" "}
            {bestStreak}.{" "}
            {score >= 70
              ? "Strong singing — try a higher start note."
              : score >= 40
                ? "Good progress. Slow, steady holds help most."
                : "Every singer starts here. Hum the note first, then sing it."}
          </>
        ) : (
          "Press Start singing and allow the microphone."
        )}
      </p>
    </div>
  );
}

// --- range finder -------------------------------------------------------

export function RangeFinder() {
  const saved = useSyncExternalStore(
    subscribeCoach,
    getCoachData,
    getServerCoachData,
  );
  const savedLow = saved.rangeLowMidi;
  const savedHigh = saved.rangeHighMidi;
  const [mode, setMode] = useState<"low" | "high" | null>(null);
  const [low, setLow] = useState<number | null>(null);
  const [high, setHigh] = useState<number | null>(null);
  const shownLow = low ?? savedLow;
  const shownHigh = high ?? savedHigh;
  const [live, setLive] = useState<DetectedPitch | null>(null);
  const modeRef = useRef<"low" | "high" | null>(null);
  const stableRef = useRef<{ midi: number; since: number } | null>(null);

  const mic = useMicPitch((pitch) => {
    setLive(pitch);
    if (!pitch || !modeRef.current) return;
    const now = Date.now();
    if (!stableRef.current || stableRef.current.midi !== pitch.midi) {
      stableRef.current = { midi: pitch.midi, since: now };
      return;
    }
    // Only count notes held steady for ~0.7s, so slides and
    // squeaks do not fake a wider range.
    if (now - stableRef.current.since < 700) return;
    if (modeRef.current === "low") {
      setLow((prev) => (prev === null ? pitch.midi : Math.min(prev, pitch.midi)));
    } else {
      setHigh((prev) =>
        prev === null ? pitch.midi : Math.max(prev, pitch.midi),
      );
    }
  });

  function begin(which: "low" | "high") {
    modeRef.current = which;
    setMode(which);
    stableRef.current = null;
    if (which === "low") setLow(null);
    else setHigh(null);
    void mic.start();
  }

  function finish() {
    mic.stop();
    modeRef.current = null;
    setMode(null);
    const finalLow = low ?? savedLow;
    const finalHigh = high ?? savedHigh;
    if (finalLow !== null && finalHigh !== null) saveRange(finalLow, finalHigh);
  }

  return (
    <div>
      <p className="text-sm leading-relaxed text-muted">
        Find your comfortable range. Sing your lowest easy note
        (not a whisper, not forced), hold it, then your highest
        easy note. Stop before it hurts — comfortable is the goal.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => begin("low")}
          disabled={mode !== null}
          className={ghostButtonClass}
        >
          <Mic className="h-4 w-4" aria-hidden /> Sing lowest note
        </button>
        <button
          type="button"
          onClick={() => begin("high")}
          disabled={mode !== null}
          className={ghostButtonClass}
        >
          <Mic className="h-4 w-4" aria-hidden /> Sing highest note
        </button>
        {mode && (
          <button type="button" onClick={finish} className={buttonClass}>
            <Square className="h-4 w-4" aria-hidden /> Done
          </button>
        )}
      </div>
      <MicNotice state={mic.state} message={mic.message} />
      <p role="status" className="mt-3 text-sm">
        {mode
          ? live
            ? `Listening for your ${mode} note… now hearing ${live.noteName}. Hold it steady.`
            : `Listening… sing your ${mode === "low" ? "lowest" : "highest"} comfortable note.`
          : shownLow !== null && shownHigh !== null
            ? `Your range: ${midiToName(shownLow)} to ${midiToName(shownHigh)} (${shownHigh - shownLow + 1} notes). ${voiceTypeEstimate(shownLow, shownHigh)}. Saved on this device.`
            : "Your range will appear here and save on this device."}
      </p>
    </div>
  );
}
