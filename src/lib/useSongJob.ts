// Poll a song job until it is ready or failed.
// Shared by Voice and Remix: guests poll by taskId, signed-in
// users by songId. If the job fails only because the free
// engines were busy (retryable), onRetryable is called so the
// page can resubmit automatically — the song stays in line
// instead of dying. Stops polling after 10 minutes; the job
// keeps going on the service side.
"use client";

import { useEffect, useRef, useState } from "react";
import type { Song } from "@/lib/ai/types";
import { updateSessionSong } from "@/lib/sessionSongs";
import { QUEUED_MESSAGE } from "@/lib/jobQueue";

const POLL_INTERVAL_MS = 5000;
const POLL_MAX_MS = 10 * 60 * 1000;

export function useSongJob(opts: { onRetryable?: () => void } = {}) {
  const [job, setJob] = useState<Song | null>(null);
  const [pollNote, setPollNote] = useState<string | null>(null);
  const jobRef = useRef<Song | null>(null);
  const onRetryableRef = useRef(opts.onRetryable);
  useEffect(() => {
    onRetryableRef.current = opts.onRetryable;
  });

  useEffect(() => {
    jobRef.current = job;
  });

  useEffect(() => {
    if (!job || job.status === "ready" || job.status === "failed") return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      void (async () => {
        const current = jobRef.current;
        if (!current) return;
        if (Date.now() - startedAt > POLL_MAX_MS) {
          window.clearInterval(timer);
          setPollNote(
            "Still working on the music service's side — it can take a while. Your song will appear in your library when it is ready.",
          );
          return;
        }
        try {
          const res = await fetch("/api/songs/poll", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              current.source === "db"
                ? { songId: current.id }
                : { taskId: current.providerTaskId },
            ),
          });
          if (!res.ok) return; // Transient — keep polling.
          const data: unknown = await res.json();
          if (current.source === "local") {
            const result = data as {
              status: string;
              audioUrl?: string;
              error?: string;
              retryable?: boolean;
            };
            if (result.status === "ready" && result.audioUrl) {
              updateSessionSong(current.id, {
                status: "ready",
                audioUrl: result.audioUrl,
              });
              setJob({ ...current, status: "ready", audioUrl: result.audioUrl });
            } else if (result.status === "failed" && result.retryable) {
              // Engines were busy: stay in line and resubmit.
              setPollNote(QUEUED_MESSAGE);
              onRetryableRef.current?.();
            } else if (result.status === "failed") {
              const message =
                result.error ?? "The music service could not finish this song.";
              updateSessionSong(current.id, { status: "failed", error: message });
              setJob({ ...current, status: "failed", error: message });
            }
          } else {
            const song = data as Song & { retryable?: boolean };
            if (song.status === "failed" && song.retryable) {
              setPollNote(QUEUED_MESSAGE);
              onRetryableRef.current?.();
            } else {
              setJob(song);
            }
          }
        } catch {
          // Network blip — keep polling.
        }
      })();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, job?.status]);

  return { job, setJob, pollNote, setPollNote };
}
