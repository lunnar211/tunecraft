// Client-side audio helpers for Studio tools. Everything here runs
// in the browser, free: decode any audio file, convert clips to a
// small mono WAV for AI listening, and "master" a song with EQ +
// loudness presets rendered offline, then download as WAV.

/** Decode an audio File/Blob into an AudioBuffer. */
export async function decodeAudioFile(file: Blob): Promise<AudioBuffer> {
  const bytes = await file.arrayBuffer();
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new Ctor();
  try {
    // Phones can start the context suspended; resume so decoding
    // of webm (Android) / mp4 (iPhone) recordings works.
    await ctx.resume().catch(() => undefined);
    return await ctx.decodeAudioData(bytes);
  } finally {
    void ctx.close().catch(() => undefined);
  }
}

/** Encode an AudioBuffer as a 16-bit PCM WAV blob. */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const channels = Math.min(2, buffer.numberOfChannels);
  const length = buffer.length * channels;
  const bytes = new ArrayBuffer(44 + length * 2);
  const view = new DataView(bytes);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, length * 2, true);
  const channelData = Array.from({ length: channels }, (_, i) =>
    buffer.getChannelData(i),
  );
  let offset = 44;
  for (let i = 0; i < buffer.length; i += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][i]));
      view.setInt16(offset, sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([bytes], { type: "audio/wav" });
}

/**
 * Convert a recording/upload into a small mono MP3 the AI can
 * listen to: 16 kHz, 64 kbps, at most `maxSeconds` (from the
 * start). 180 s ≈ 1.4 MB. MP3, not WAV: Gemini's free audio
 * listening rejects inline WAV clips (verified live 12 Dec 2026)
 * but answers MP3 quickly. Encoding runs in the browser (lamejs).
 */
export async function toAiMp3(
  file: Blob,
  maxSeconds = 180,
): Promise<{
  blob: Blob;
  filename: string;
  seconds: number;
  trimmed: boolean;
  converted: boolean;
}> {
  let decoded: AudioBuffer;
  try {
    decoded = await decodeAudioFile(file);
  } catch {
    // Some phones cannot decode their own recording format in
    // WebAudio. Upload the original file instead of failing —
    // Whisper accepts webm/mp4/m4a/ogg directly.
    const type = (file.type || "audio/webm").toLowerCase();
    const ext = type.includes("mp4") || type.includes("m4a")
      ? "m4a"
      : type.includes("ogg")
        ? "ogg"
        : type.includes("mpeg") || type.includes("mp3")
          ? "mp3"
          : type.includes("wav")
            ? "wav"
            : type.includes("aac")
              ? "aac"
              : "webm";
    return {
      blob: file,
      filename: `clip.${ext}`,
      seconds: 0,
      trimmed: false,
      converted: false,
    };
  }
  const seconds = Math.min(decoded.duration, maxSeconds);
  const sampleRate = 16000;
  const offline = new OfflineAudioContext(
    1,
    Math.ceil(seconds * sampleRate),
    sampleRate,
  );
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0, 0, seconds);
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = sample * 0x7fff;
  }
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const encoder = new Mp3Encoder(1, sampleRate, 64);
  const chunks: Uint8Array[] = [];
  const block = 1152;
  for (let i = 0; i < pcm.length; i += block) {
    const encoded = encoder.encodeBuffer(pcm.subarray(i, i + block));
    if (encoded.length > 0) chunks.push(encoded);
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) chunks.push(flushed);
  return {
    blob: new Blob(chunks as BlobPart[], { type: "audio/mpeg" }),
    filename: "clip.mp3",
    seconds: Math.round(seconds),
    trimmed: decoded.duration > maxSeconds + 1,
    converted: true,
  };
}

export type MasterPreset = {
  id: string;
  label: string;
  hint: string;
  /** dB gains: low shelf 120 Hz, peaking 1 kHz, high shelf 8 kHz. */
  eq: [number, number, number];
  /** Target peak after loudness normalize, in dBFS (negative). */
  peakDb: number;
  /** Compressor threshold dB; lower = more punch/glue. */
  threshold: number;
};

export const MASTER_PRESETS: MasterPreset[] = [
  {
    id: "balanced",
    label: "Balanced",
    hint: "Clean loudness for sharing anywhere",
    eq: [1, 0, 1],
    peakDb: -1,
    threshold: -18,
  },
  {
    id: "warm",
    label: "Warm",
    hint: "Soft folk / lok feel, gentle highs",
    eq: [3, 1, -2],
    peakDb: -1.5,
    threshold: -20,
  },
  {
    id: "bright",
    label: "Bright Pop",
    hint: "Shiny vocals and sparkle",
    eq: [0, 2, 4],
    peakDb: -1,
    threshold: -16,
  },
  {
    id: "bass",
    label: "Bass Boost",
    hint: "EDM / hip-hop weight",
    eq: [6, -1, 2],
    peakDb: -1,
    threshold: -14,
  },
  {
    id: "loud",
    label: "Loud & Punchy",
    hint: "Maximum energy for reels and shorts",
    eq: [2, 2, 3],
    peakDb: -0.5,
    threshold: -12,
  },
];

export type MasterOptions = {
  fadeInSeconds: number;
  fadeOutSeconds: number;
};

/**
 * Render a mastered copy: EQ preset -> gentle compressor ->
 * loudness normalize to the preset peak -> optional fades.
 * Returns a WAV blob plus honest before/after peak readings.
 */
export async function masterAudio(
  file: Blob,
  preset: MasterPreset,
  options: MasterOptions,
): Promise<{ blob: Blob; beforeDb: number; afterDb: number; seconds: number }> {
  const decoded = await decodeAudioFile(file);
  const channels = Math.min(2, decoded.numberOfChannels);
  const offline = new OfflineAudioContext(
    channels,
    decoded.length,
    decoded.sampleRate,
  );
  const source = offline.createBufferSource();
  source.buffer = decoded;

  const low = offline.createBiquadFilter();
  low.type = "lowshelf";
  low.frequency.value = 120;
  low.gain.value = preset.eq[0];
  const mid = offline.createBiquadFilter();
  mid.type = "peaking";
  mid.frequency.value = 1000;
  mid.Q.value = 0.8;
  mid.gain.value = preset.eq[1];
  const high = offline.createBiquadFilter();
  high.type = "highshelf";
  high.frequency.value = 8000;
  high.gain.value = preset.eq[2];

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = preset.threshold;
  compressor.knee.value = 18;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.25;

  const fadeGain = offline.createGain();
  const duration = decoded.duration;
  const fadeIn = Math.min(options.fadeInSeconds, duration / 2);
  const fadeOut = Math.min(options.fadeOutSeconds, duration / 2);
  fadeGain.gain.setValueAtTime(fadeIn > 0 ? 0 : 1, 0);
  if (fadeIn > 0) fadeGain.gain.linearRampToValueAtTime(1, fadeIn);
  if (fadeOut > 0) {
    fadeGain.gain.setValueAtTime(1, Math.max(fadeIn, duration - fadeOut));
    fadeGain.gain.linearRampToValueAtTime(0, duration);
  }

  source.connect(low);
  low.connect(mid);
  mid.connect(high);
  high.connect(compressor);
  compressor.connect(fadeGain);
  fadeGain.connect(offline.destination);
  source.start();

  const rendered = await offline.startRendering();

  const peakOf = (buffer: AudioBuffer): number => {
    let peak = 0;
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i += 1) {
        const value = Math.abs(data[i]);
        if (value > peak) peak = value;
      }
    }
    return peak;
  };
  const beforePeak = peakOf(decoded);
  const renderedPeak = peakOf(rendered);
  const targetPeak = Math.pow(10, preset.peakDb / 20);
  const normalizeGain =
    renderedPeak > 0 ? Math.min(targetPeak / renderedPeak, 8) : 1;

  // Apply normalize gain into a fresh buffer for WAV export.
  const outCtx = new OfflineAudioContext(
    channels,
    rendered.length,
    rendered.sampleRate,
  );
  const outSource = outCtx.createBufferSource();
  outSource.buffer = rendered;
  const outGain = outCtx.createGain();
  outGain.gain.value = normalizeGain;
  outSource.connect(outGain);
  outGain.connect(outCtx.destination);
  outSource.start();
  const mastered = await outCtx.startRendering();

  const toDb = (peak: number) =>
    peak > 0 ? Math.round(20 * Math.log10(peak) * 10) / 10 : -60;
  return {
    blob: audioBufferToWav(mastered),
    beforeDb: toDb(beforePeak),
    afterDb: toDb(peakOf(mastered)),
    seconds: Math.round(duration),
  };
}
