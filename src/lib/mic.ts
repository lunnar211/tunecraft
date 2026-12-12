// Shared microphone helpers — real-phone hardening (12 Dec 2026).
// Every mic flow (Studio recording, Voice recording, Coach pitch,
// Learn tuner) goes through here so permission errors always show
// a clear simple-English message with what to do, constraints
// fall back to plain { audio: true } on devices that reject fancy
// ones, and MediaRecorder gets a mime type the phone supports
// (Android Chrome: webm/opus, iOS Safari: mp4). Client only.

export type MicErrorKind =
  | "denied"
  | "no-mic"
  | "busy"
  | "unsupported"
  | "insecure"
  | "unknown";

export class MicError extends Error {
  kind: MicErrorKind;
  constructor(kind: MicErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

const DENIED_MESSAGE =
  "Microphone permission was not given. Tap Allow when the phone asks. " +
  "If no question appeared: in the TuneCraft app open phone Settings → Apps → " +
  "TuneCraft → Permissions → Microphone → Allow; in a browser tap the lock / " +
  "site-settings icon near the address and allow Microphone. Then try again.";

function mapGetUserMediaError(err: unknown): MicError {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return new MicError("denied", DENIED_MESSAGE);
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return new MicError(
      "no-mic",
      "No microphone was found on this device. Connect a microphone, or upload an audio file instead.",
    );
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return new MicError(
      "busy",
      "The microphone is busy in another app (call, recorder, camera). Close that app, then try again.",
    );
  }
  return new MicError(
    "unknown",
    "The microphone could not start. Check mic permission in settings, then try again — or upload an audio file instead.",
  );
}

/**
 * Ask for the microphone. `raw` prefers no echo cancellation /
 * noise suppression (better for pitch detection); if the device
 * rejects those constraints we retry with plain { audio: true }.
 * Throws MicError with a user-ready message on failure.
 */
export async function requestMicStream(raw = false): Promise<MediaStream> {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    throw new MicError(
      "insecure",
      "Microphone needs a secure (https) page. Open TuneCraft from its normal https link or the app, then try again.",
    );
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new MicError(
      "unsupported",
      "This browser does not support microphone recording. Try Chrome on Android, Safari on iPhone, or the TuneCraft app — or upload an audio file instead.",
    );
  }
  const attempts: MediaStreamConstraints[] = raw
    ? [
        {
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        },
        { audio: true },
      ]
    : [
        {
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        },
        { audio: true },
      ];
  let lastError: unknown = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      const name = err instanceof Error ? err.name : "";
      // Permission denial will not change with different
      // constraints — stop and explain instead of re-asking.
      if (name === "NotAllowedError" || name === "SecurityError") break;
    }
  }
  throw mapGetUserMediaError(lastError);
}

const RECORDER_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "",
];

/** First MediaRecorder mime type this phone/browser supports. */
export function pickRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const mime of RECORDER_MIME_CANDIDATES) {
    if (!mime) return "";
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // isTypeSupported can throw on very old engines — keep going.
    }
  }
  return "";
}

/** File extension that matches a recording mime type. */
export function extensionForMime(mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime.includes("mp4") || mime.includes("m4a")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("aac")) return "aac";
  return "webm";
}

/**
 * Create a MediaRecorder with a supported mime type.
 * Throws MicError("unsupported") with guidance when the browser
 * has no MediaRecorder at all (very old WebViews).
 */
export function createRecorder(stream: MediaStream): MediaRecorder {
  if (typeof MediaRecorder === "undefined") {
    throw new MicError(
      "unsupported",
      "This browser cannot record audio. Try Chrome on Android, Safari on iPhone, or the TuneCraft app — or upload an audio file instead.",
    );
  }
  const mimeType = pickRecorderMime();
  try {
    return mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
  } catch {
    return new MediaRecorder(stream);
  }
}

/** User-ready message for any mic failure. */
export function micErrorMessage(err: unknown): string {
  if (err instanceof MicError) return err.message;
  return mapGetUserMediaError(err).message;
}
