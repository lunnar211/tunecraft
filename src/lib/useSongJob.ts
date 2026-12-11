// Poll a song job until it is ready or failed.
// Shared by Voice (and available to other pages): guests poll by
// taskId, signed-in users by songId. Stops after 10 minutes —
// the job keeps going on the service side.
"use client";

import { useEffect, useRef, useState } from "react";
import type { Song } from "@/lib/ai/types";
import { updateSessionSong } from "@/lib/sessionSongs";

const POLL_INTERVAL_MS = 5000;
const POLL_MAX_MS = 10 * 60 * 1000;

export function useSongJob() {
  const [job, setJob] = useState<Song | null>(null);
  const [pollNote, setPollNote] = useState<string | null>(null);
  const jobRef = useRef<Song | null>(null);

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
            };
            if (result.status === "ready" && result.audioUrl) {
              updateSessionSong(current.id, {
                status: "ready",
                audioUrl: result.audioUrl,
              });
              setJob({ ...current, status: "ready", audioUrl: result.audioUrl });
            } else if (result.status === "failed") {
              const message =
                result.error ?? "The music service could not finish this song.";
              updateSessionSong(current.id, { status: "failed", error: message });
              setJob({ ...current, status: "failed", error: message });
            }
          } else {
            setJob(data as Song);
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
