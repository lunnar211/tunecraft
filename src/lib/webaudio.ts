// Small WebAudio helpers shared by Learn, Voice pitch practice
// and the Beat Maker: play a clean tone, and detect the pitch
// of a microphone signal with autocorrelation. Client only.

let sharedContext: AudioContext | null = null;

export function audioContext(): AudioContext {
  if (!sharedContext) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    sharedContext = new Ctor();
  }
  if (sharedContext.state === "suspended") {
    void sharedContext.resume();
  }
  return sharedContext;
}

/** Play one note (piano-like envelope) at a frequency. */
export function playTone(
  frequency: number,
  seconds = 1.2,
  when = 0,
  gainValue = 0.22,
): void {
  const ctx = audioContext();
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(gainValue, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

/** Frequency of a MIDI note number (69 = A4 = 440 Hz). */
export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Note name + octave for a MIDI number, e.g. 60 -> "C4". */
export function midiToName(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export type DetectedPitch = {
  frequency: number;
  midi: number;
  noteName: string;
  /** How far from the nearest note, in cents (-50..50). */
  cents: number;
};

/**
 * Autocorrelation pitch detection on a time-domain buffer.
 * Returns null when the signal is too quiet or not clearly
 * pitched (silence, noise, speech consonants).
 */
export function detectPitch(
  buffer: Float32Array,
  sampleRate: number,
): DetectedPitch | null {
  const size = buffer.length;
  let rms = 0;
  for (let i = 0; i < size; i++) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / size);
  if (rms < 0.01) return null;

  // Trim quiet edges.
  let start = 0;
  let end = size - 1;
  const threshold = 0.2;
  for (let i = 0; i < size / 2; i++) {
    if (Math.abs(buffer[i]) < threshold) start = i;
    else break;
  }
  for (let i = 1; i < size / 2; i++) {
    if (Math.abs(buffer[size - i]) < threshold) end = size - i;
    else break;
  }
  const trimmed = buffer.slice(start, end);
  const n = trimmed.length;
  if (n < 512) return null;

  const correlations = new Float32Array(n);
  for (let lag = 0; lag < n; lag++) {
    let sum = 0;
    for (let i = 0; i < n - lag; i++) {
      sum += trimmed[i] * trimmed[i + lag];
    }
    correlations[lag] = sum;
  }

  // Find the first dip, then the highest peak after it.
  let lag = 0;
  while (lag < n - 1 && correlations[lag] > correlations[lag + 1]) lag++;
  let bestLag = -1;
  let bestValue = -1;
  for (let i = lag; i < n; i++) {
    if (correlations[i] > bestValue) {
      bestValue = correlations[i];
      bestLag = i;
    }
  }
  if (bestLag <= 0) return null;

  // Parabolic interpolation for a finer period estimate.
  let shift = 0;
  if (bestLag > 0 && bestLag < n - 1) {
    const a = correlations[bestLag - 1];
    const b = correlations[bestLag];
    const c = correlations[bestLag + 1];
    const denom = a - 2 * b + c;
    if (denom !== 0) shift = (0.5 * (a - c)) / denom;
  }
  const frequency = sampleRate / (bestLag + shift);
  if (frequency < 50 || frequency > 2000) return null;

  const exactMidi = 69 + 12 * Math.log2(frequency / 440);
  const midi = Math.round(exactMidi);
  return {
    frequency,
    midi,
    noteName: midiToName(midi),
    cents: Math.round((exactMidi - midi) * 100),
  };
}
