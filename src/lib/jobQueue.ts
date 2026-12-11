// Client-side queue for song generation. There is no daily song
// limit: when every free engine is busy, the song stays in line
// and the submit is retried automatically with backoff for up to
// 30 minutes, until it starts or the user cancels. The status
// text is honest — a queued song is never shown as finished.
"use client";

import type { Song } from "@/lib/ai/types";

export const QUEUED_MESSAGE =
  "Free engines are busy right now. Your song is in line and will " +
  "start automatically — keep this tab open.";

export type SubmitOutcome =
  | { ok: true; song: Song }
  | { ok: false; busy: boolean; message: string };

const MAX_QUEUE_MS = 30 * 60 * 1000;
// First retry sooner (engines often free up in a minute), then
// settle into a gentle 2-minute rhythm.
const BACKOFF_MS = [45_000, 60_000, 90_000, 120_000];

/** Parse a generate/voice/remix response into a SubmitOutcome. */
export async function outcomeFromResponse(
  res: Response,
): Promise<SubmitOutcome> {
  const data = (await res.json().catch(() => null)) as
    | (Song & { error?: string; message?: string; retryable?: boolean })
    | null;
  if (res.ok && data && typeof data.id === "string") {
    return { ok: true, song: data };
  }
  const busy =
    data?.error === "busy" || data?.retryable === true || res.status === 429;
  return {
    ok: false,
    busy,
    message: busy
      ? QUEUED_MESSAGE
      : (data?.message ??
        "The music service could not start this song. Please try again."),
  };
}

async function sleepCheckingCancel(
  ms: number,
  isCancelled: () => boolean,
): Promise<boolean> {
  const step = 1000;
  let waited = 0;
  while (waited < ms) {
    if (isCancelled()) return false;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(step, ms - waited)),
    );
    waited += step;
  }
  return !isCancelled();
}

/**
 * Submit, and while the engines answer "busy", wait and resubmit
 * automatically. onQueued fires before each wait so the UI can
 * show the honest in-line status and a cancel button.
 */
export async function submitWithQueueRetry(
  submit: () => Promise<SubmitOutcome>,
  opts: {
    onQueued?: (attempt: number) => void;
    isCancelled?: () => boolean;
  } = {},
): Promise<SubmitOutcome> {
  const isCancelled = opts.isCancelled ?? (() => false);
  const startedAt = Date.now();
  let attempt = 0;
  for (;;) {
    const outcome = await submit();
    if (outcome.ok || !outcome.busy) return outcome;
    attempt += 1;
    if (isCancelled() || Date.now() - startedAt > MAX_QUEUE_MS) {
      return {
        ok: false,
        busy: true,
        message:
          "The free engines stayed busy for a long time. Your idea is " +
          "saved — please press Generate again in a little while.",
      };
    }
    opts.onQueued?.(attempt);
    const wait =
      BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)];
    const proceed = await sleepCheckingCancel(wait, isCancelled);
    if (!proceed) {
      return {
        ok: false,
        busy: true,
        message: "Cancelled. Your idea is saved — generate any time.",
      };
    }
  }
}
