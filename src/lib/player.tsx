// Persistent audio player: one HTMLAudioElement for the whole app,
// queue + playback state in React context, restored from localStorage
// on refresh (but never autoplaying).
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Song } from "@/lib/ai/types";
import { addListenedSeconds, recordPlay, recordPlayStart } from "@/lib/listening";
import { isLocalImportedSong, resolveLocalAudioUrl } from "@/lib/localAudio";

export type LoopMode = "off" | "one" | "all";

export type EqPreset = "flat" | "bass" | "vocal" | "treble" | "chill";
export type SleepTimer = number | "end" | null; // minutes, end of song, or off

export const EQ_PRESETS: { value: EqPreset; label: string }[] = [
  { value: "flat", label: "Flat" },
  { value: "bass", label: "Bass Boost" },
  { value: "vocal", label: "Vocal" },
  { value: "treble", label: "Treble" },
  { value: "chill", label: "Chill" },
];

/** Biquad gains (dB) for low-shelf / peaking / high-shelf. */
const EQ_GAINS: Record<EqPreset, [number, number, number]> = {
  flat: [0, 0, 0],
  bass: [7, 1, -1],
  vocal: [-2, 5, 2],
  treble: [-1, 1, 7],
  chill: [3, -1, -4],
};

const STORAGE_KEY = "tunecraft-player";

type PersistedPlayer = {
  queue: Song[];
  currentId: string | null;
};

export type PlayerContextValue = {
  queue: Song[];
  currentIndex: number;
  currentSong: Song | null;
  isPlaying: boolean;
  loop: LoopMode;
  shuffle: boolean;
  currentTime: number;
  duration: number;
  /** Plain-English playback problem, or null. Never a raw error. */
  error: string | null;
  playSong: (song: Song, queue?: Song[]) => void;
  playQueue: (songs: Song[], startIndex?: number) => void;
  togglePlay: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  toggleLoop: () => void;
  setLoopMode: (mode: LoopMode) => void;
  toggleShuffle: () => void;
  clearQueue: () => void;
  /** Playback speed 0.5–1.5 (practice control). */
  speed: number;
  setSpeed: (speed: number) => void;
  /** A-B practice loop in seconds, or null when off. */
  abLoop: { a: number; b: number | null } | null;
  /** First tap sets A, second tap sets B, third clears. */
  cycleAbLoop: () => void;
  clearAbLoop: () => void;
  /** Add a song to the end of the queue (starts playing if empty). */
  addToQueue: (song: Song) => void;
  /** Play a song right after the current one. */
  playNext: (song: Song) => void;
  removeFromQueue: (index: number) => void;
  moveInQueue: (index: number, direction: -1 | 1) => void;
  jumpTo: (index: number) => void;
  sleepTimer: SleepTimer;
  setSleepTimer: (timer: SleepTimer) => void;
  eqPreset: EqPreset;
  setEqPreset: (preset: EqPreset) => void;
  /** Honest equalizer note (e.g. source blocks EQ), or null. */
  eqNote: string | null;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function usePlayer(): PlayerContextValue {
  const value = useContext(PlayerContext);
  if (!value) throw new Error("usePlayer must be used inside <PlayerProvider>");
  return value;
}

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Build the play order for a queue. With shuffle on, the song at
 * startIndex plays first and the rest are shuffled behind it.
 */
function orderedQueue(
  songs: Song[],
  startIndex: number,
  shuffleOn: boolean,
): { queue: Song[]; index: number } {
  const start = Math.max(0, Math.min(startIndex, songs.length - 1));
  if (!shuffleOn || songs.length <= 1) return { queue: songs, index: start };
  const current = songs[start];
  const rest = shuffled(songs.filter((_, i) => i !== start));
  return { queue: [current, ...rest], index: 0 };
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState<LoopMode>("off");
  const [shuffle, setShuffle] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeedState] = useState(1);
  const [abLoop, setAbLoop] = useState<{ a: number; b: number | null } | null>(
    null,
  );
  const [sleepTimer, setSleepTimerState] = useState<SleepTimer>(null);
  const sleepEndRef = useRef(false);
  const [eqPreset, setEqPresetState] = useState<EqPreset>("flat");
  const [eqNote, setEqNote] = useState<string | null>(null);
  const eqRef = useRef<{
    ctx: AudioContext;
    filters: BiquadFilterNode[];
  } | null>(null);
  const abLoopRef = useRef(abLoop);
  const listenedRef = useRef<{ song: Song | null; pending: number; lastTime: number | null }>({ song: null, pending: 0, lastTime: null });
  useEffect(() => {
    abLoopRef.current = abLoop;
  }, [abLoop]);

  const currentSong = queue[currentIndex] ?? null;

  // The audio element's listeners are attached once; they read the
  // latest state through this ref so they never go stale.
  const stateRef = useRef({ queue, currentIndex, loop, shuffle, isPlaying });
  useEffect(() => {
    stateRef.current = { queue, currentIndex, loop, shuffle, isPlaying };
  });

  // Restore the queue + current song from the last session after
  // mount. This must NOT happen during the first render: the
  // server renders an empty player, so restoring synchronously on
  // the client causes a React hydration mismatch (#418) for every
  // returning user. Deliberately does NOT autoplay.
  useEffect(() => {
    // One-time restore after mount, in a frame callback so the
    // first client render matches the server HTML exactly.
    const frame = requestAnimationFrame(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedPlayer;
        const queue = Array.isArray(parsed.queue)
          ? parsed.queue.filter(
              (song): song is Song =>
                typeof song === "object" &&
                song !== null &&
                typeof song.id === "string" &&
                typeof song.title === "string" &&
                Array.isArray(song.styleTags),
            )
          : [];
        if (queue.length > 0) {
          setQueue(queue);
          const found = parsed.currentId
            ? queue.findIndex((s) => s.id === parsed.currentId)
            : 0;
          setCurrentIndex(found >= 0 ? found : 0);
        }
      }
    } catch {
      // Corrupt storage — start with an empty queue.
    }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // Reset the clock and error when the song changes (render
  // adjustment, settled before commit).
  const [prevSongId, setPrevSongId] = useState<string | null>(null);
  const currentId = currentSong?.id ?? null;
  if (currentId !== prevSongId) {
    setPrevSongId(currentId);
    setDuration(0);
    setCurrentTime(0);
    if (!currentSong) {
      setError(null);
    } else if (!currentSong.audioUrl) {
      setError("This song has no audio file yet.");
      setIsPlaying(false);
    } else {
      setError(null);
    }
  }

  // Create the single audio element and wire its events.
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audioRef.current = audio;

    const onTimeUpdate = () => {
      const listened = listenedRef.current;
      if (listened.song && listened.lastTime !== null && !audio.paused) {
        const delta = audio.currentTime - listened.lastTime;
        if (delta > 0 && delta <= 2.5) listened.pending += delta;
        if (listened.pending >= 5) {
          addListenedSeconds(listened.song, listened.pending);
          listened.pending = 0;
        }
      }
      listened.lastTime = audio.currentTime;
      const loop = abLoopRef.current;
      if (loop && loop.b !== null && audio.currentTime >= loop.b) {
        audio.currentTime = loop.a;
      }
      setCurrentTime(audio.currentTime);
    };
    const onLoadedMetadata = () => {
      const d = audio.duration;
      setDuration(Number.isFinite(d) ? d : 0);
    };
    const onEnded = () => {
      if (sleepEndRef.current) {
        sleepEndRef.current = false;
        setSleepTimerState(null);
        setIsPlaying(false);
        setCurrentTime(0);
        return;
      }
      const { queue: q, currentIndex: i, loop: l, shuffle: s } = stateRef.current;
      if (l === "one") {
        audio.currentTime = 0;
        void audio.play().catch(() => {
          setError("Couldn't replay this song — the audio file may be unavailable.");
          setIsPlaying(false);
        });
        return;
      }
      if (q.length === 0) {
        setIsPlaying(false);
        return;
      }
      if (s && q.length > 1) {
        let nextIndex = i;
        while (nextIndex === i) nextIndex = Math.floor(Math.random() * q.length);
        setCurrentIndex(nextIndex);
        return;
      }
      if (i < q.length - 1) {
        setCurrentIndex(i + 1);
      } else if (l === "all") {
        setCurrentIndex(0);
      } else {
        setIsPlaying(false);
        setCurrentTime(0);
      }
    };
    const onError = () => {
      // Ignore errors for an empty source (e.g. after clearing).
      if (!stateRef.current.queue[stateRef.current.currentIndex]?.audioUrl) return;
      setError("Couldn't play this song — the audio file may be unavailable. Try another song.");
      setIsPlaying(false);
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, []);

  // Persist the queue + current song id on every change.
  // The queue is already restored during the first render (see
  // above), so there is nothing to guard against here.
  useEffect(() => {
    try {
      const payload: PersistedPlayer = {
        queue,
        currentId: queue[currentIndex]?.id ?? null,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Storage full or unavailable — playback still works.
    }
  }, [queue, currentIndex]);

  // Keep the audio element's source in step with the current song,
  // and start playback when the user has asked for it. Time,
  // duration and error resets live in the render adjustment above.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentSong || !currentSong.audioUrl) {
      audio.removeAttribute("src");
      audio.load();
      return;
    }
    let cancelled = false;
    void (async () => {
      const source = isLocalImportedSong(currentSong)
        ? await resolveLocalAudioUrl(currentSong)
        : currentSong.audioUrl;
      if (cancelled) return;
      if (!source) {
        setError("This imported file is no longer stored in this browser. Import it again from Library.");
        setIsPlaying(false);
        return;
      }
      if (audio.getAttribute("src") !== source) {
        audio.src = source;
        audio.load();
      }
      if (isPlaying) {
        void audio.play().catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError("Couldn't play this song — the audio file may be unavailable.");
          setIsPlaying(false);
        });
      }
    })();
    return () => { cancelled = true; };
  }, [currentSong, isPlaying]);

  // Practice speed applies to the audio element immediately.
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed, currentSong]);

  // A-B loop belongs to one song; clear it when the song changes.
  const abSongIdRef = useRef<string | null>(null);
  useEffect(() => {
    const id = currentSong?.id ?? null;
    if (abSongIdRef.current !== id) {
      abSongIdRef.current = id;
      setAbLoop(null);
    }
  }, [currentSong]);

  // Pause as soon as playback is toggled off.
  useEffect(() => {
    if (!isPlaying) {
      audioRef.current?.pause();
      const listened = listenedRef.current;
      if (listened.song && listened.pending > 0) {
        addListenedSeconds(listened.song, listened.pending);
        listened.pending = 0;
      }
      listened.lastTime = null;
    }
  }, [isPlaying]);

  // Recently Played: record each song once when it starts playing.
  const lastRecordedRef = useRef<string | null>(null);
  useEffect(() => {
    if (isPlaying && currentSong && lastRecordedRef.current !== currentSong.id) {
      lastRecordedRef.current = currentSong.id;
      recordPlay(currentSong);
      recordPlayStart(currentSong);
      listenedRef.current = { song: currentSong, pending: 0, lastTime: null };
    }
    if (!isPlaying) lastRecordedRef.current = null;
  }, [isPlaying, currentSong]);

  const setSleepTimer = useCallback((timer: SleepTimer) => {
    sleepEndRef.current = timer === "end";
    setSleepTimerState(timer);
  }, []);

  // Sleep timer countdown (minutes mode).
  useEffect(() => {
    if (typeof sleepTimer !== "number") return;
    const id = window.setTimeout(() => {
      audioRef.current?.pause();
      setIsPlaying(false);
      setSleepTimerState(null);
    }, sleepTimer * 60 * 1000);
    return () => window.clearTimeout(id);
  }, [sleepTimer]);

  /**
   * Equalizer via WebAudio biquads. A MediaElementSource reroutes
   * the audio permanently, and non-CORS audio would go silent —
   * so first probe whether the current song's source allows CORS.
   * If not, keep Flat and say so honestly instead of muting music.
   */
  const setEqPreset = useCallback(
    async (preset: EqPreset) => {
      const audio = audioRef.current;
      if (preset === "flat") {
        eqRef.current?.filters.forEach((filter) => {
          filter.gain.value = 0;
        });
        setEqPresetState("flat");
        setEqNote(null);
        return;
      }
      if (!audio || !currentSong?.audioUrl) {
        setEqNote("Play a song first, then choose an equalizer preset.");
        return;
      }
      if (!eqRef.current && !isLocalImportedSong(currentSong)) {
        try {
          const probe = await fetch(currentSong.audioUrl, {
            method: "GET",
            headers: { Range: "bytes=0-0" },
            mode: "cors",
          });
          if (!probe.ok && probe.status !== 206) throw new Error("cors");
          await probe.body?.cancel().catch(() => undefined);
        } catch {
          setEqNote(
            "Equalizer is not available for this song's audio source, so playback stays Flat.",
          );
          setEqPresetState("flat");
          return;
        }
        try {
          const ctx = new AudioContext();
          audio.crossOrigin = "anonymous";
          const source = ctx.createMediaElementSource(audio);
          const low = ctx.createBiquadFilter();
          low.type = "lowshelf";
          low.frequency.value = 200;
          const mid = ctx.createBiquadFilter();
          mid.type = "peaking";
          mid.frequency.value = 1000;
          mid.Q.value = 0.8;
          const high = ctx.createBiquadFilter();
          high.type = "highshelf";
          high.frequency.value = 4000;
          source.connect(low).connect(mid).connect(high).connect(ctx.destination);
          eqRef.current = { ctx, filters: [low, mid, high] };
          // Reload so the element fetches with CORS from now on.
          const wasPlaying = !audio.paused;
          const at = audio.currentTime;
          audio.load();
          audio.currentTime = at;
          if (wasPlaying) await audio.play().catch(() => undefined);
        } catch {
          setEqNote("Equalizer could not start in this browser, so playback stays Flat.");
          setEqPresetState("flat");
          return;
        }
      }
      const eq = eqRef.current;
      if (!eq) {
        setEqNote(
          "Equalizer is not available for imported device files, so playback stays Flat.",
        );
        setEqPresetState("flat");
        return;
      }
      if (eq.ctx.state === "suspended") await eq.ctx.resume().catch(() => undefined);
      EQ_GAINS[preset].forEach((gain, i) => {
        eq.filters[i].gain.value = gain;
      });
      setEqPresetState(preset);
      setEqNote(null);
    },
    [currentSong],
  );

  const playQueue = useCallback(
    (songs: Song[], startIndex = 0) => {
      if (songs.length === 0) return;
      const { queue: ordered, index } = orderedQueue(songs, startIndex, shuffle);
      setError(null);
      setQueue(ordered);
      setCurrentIndex(index);
      setIsPlaying(true);
    },
    [shuffle],
  );

  const playSong = useCallback(
    (song: Song, songs?: Song[]) => {
      if (songs && songs.length > 0) {
        const index = songs.findIndex((s) => s.id === song.id);
        playQueue(songs, index >= 0 ? index : 0);
        return;
      }
      setError(null);
      const at = queue.findIndex((s) => s.id === song.id);
      if (at >= 0) {
        setCurrentIndex(at);
      } else {
        setQueue([...queue, song]);
        setCurrentIndex(queue.length);
      }
      setIsPlaying(true);
    },
    [playQueue, queue],
  );

  const togglePlay = useCallback(() => {
    if (!currentSong) return;
    if (!currentSong.audioUrl) {
      setError("This song has no audio file yet.");
      return;
    }
    setError(null);
    setIsPlaying((prev) => !prev);
  }, [currentSong]);

  const next = useCallback(() => {
    const { queue: q, currentIndex: i, loop: l, shuffle: s } = stateRef.current;
    if (q.length === 0) return;
    if (s && q.length > 1) {
      let nextIndex = i;
      while (nextIndex === i) nextIndex = Math.floor(Math.random() * q.length);
      setCurrentIndex(nextIndex);
      return;
    }
    if (i < q.length - 1) {
      setCurrentIndex(i + 1);
    } else if (l === "all") {
      setCurrentIndex(0);
    } else {
      setIsPlaying(false);
    }
  }, []);

  const prev = useCallback(() => {
    const { queue: q, currentIndex: i, loop: l } = stateRef.current;
    if (q.length === 0) return;
    const audio = audioRef.current;
    // Restart the song if we are a few seconds in.
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (i > 0) {
      setCurrentIndex(i - 1);
    } else if (l === "all") {
      setCurrentIndex(q.length - 1);
    }
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const target = Math.max(0, Math.min(seconds, audio.duration || 0));
    audio.currentTime = target;
    setCurrentTime(target);
  }, []);

  const setLoopMode = useCallback((mode: LoopMode) => setLoop(mode), []);

  const toggleLoop = useCallback(() => {
    setLoop((prev) => (prev === "off" ? "all" : prev === "all" ? "one" : "off"));
  }, []);

  const toggleShuffle = useCallback(() => {
    const nextShuffle = !shuffle;
    setShuffle(nextShuffle);
    if (nextShuffle) {
      // Reorder so the current song stays first, rest shuffled.
      if (queue.length > 1 && currentIndex >= 0 && currentIndex < queue.length) {
        const current = queue[currentIndex];
        const rest = shuffled(queue.filter((_, idx) => idx !== currentIndex));
        setQueue([current, ...rest]);
        setCurrentIndex(0);
      }
    }
    // Turning shuffle off keeps the current order — the original
    // order is not recoverable once shuffled.
  }, [shuffle, queue, currentIndex]);

  const clearQueue = useCallback(() => {
    audioRef.current?.pause();
    setQueue([]);
    setCurrentIndex(0);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
  }, []);

  const addToQueue = useCallback(
    (song: Song) => {
      if (queue.length === 0) {
        setQueue([song]);
        setCurrentIndex(0);
        setIsPlaying(true);
        return;
      }
      setQueue([...queue, song]);
    },
    [queue],
  );

  const playNext = useCallback(
    (song: Song) => {
      if (queue.length === 0) {
        setQueue([song]);
        setCurrentIndex(0);
        setIsPlaying(true);
        return;
      }
      const next = [...queue];
      next.splice(currentIndex + 1, 0, song);
      setQueue(next);
    },
    [queue, currentIndex],
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      if (index < 0 || index >= queue.length) return;
      const next = queue.filter((_, i) => i !== index);
      setQueue(next);
      if (next.length === 0) {
        audioRef.current?.pause();
        setCurrentIndex(0);
        setIsPlaying(false);
      } else if (index < currentIndex) {
        setCurrentIndex(currentIndex - 1);
      } else if (index === currentIndex) {
        setCurrentIndex(Math.min(index, next.length - 1));
      }
    },
    [queue, currentIndex],
  );

  const moveInQueue = useCallback(
    (index: number, direction: -1 | 1) => {
      const target = index + direction;
      if (index < 0 || index >= queue.length || target < 0 || target >= queue.length) return;
      const next = [...queue];
      [next[index], next[target]] = [next[target], next[index]];
      setQueue(next);
      if (currentIndex === index) setCurrentIndex(target);
      else if (currentIndex === target) setCurrentIndex(index);
    },
    [queue, currentIndex],
  );

  const jumpTo = useCallback(
    (index: number) => {
      if (index < 0 || index >= queue.length) return;
      setError(null);
      setCurrentIndex(index);
      setIsPlaying(true);
    },
    [queue],
  );

  const setSpeed = useCallback((next: number) => {
    setSpeedState(Math.max(0.5, Math.min(1.5, next)));
  }, []);

  const cycleAbLoop = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setAbLoop((prev) => {
      if (!prev) return { a: audio.currentTime, b: null };
      if (prev.b === null) {
        return audio.currentTime > prev.a
          ? { a: prev.a, b: audio.currentTime }
          : { a: audio.currentTime, b: null };
      }
      return null;
    });
  }, []);

  const clearAbLoop = useCallback(() => setAbLoop(null), []);

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue,
      currentIndex,
      currentSong,
      isPlaying,
      loop,
      shuffle,
      currentTime,
      duration,
      error,
      playSong,
      playQueue,
      togglePlay,
      next,
      prev,
      seek,
      toggleLoop,
      setLoopMode,
      toggleShuffle,
      clearQueue,
      speed,
      setSpeed,
      abLoop,
      cycleAbLoop,
      clearAbLoop,
      addToQueue,
      playNext,
      removeFromQueue,
      moveInQueue,
      jumpTo,
      sleepTimer,
      setSleepTimer,
      eqPreset,
      setEqPreset,
      eqNote,
    }),
    [
      queue,
      currentIndex,
      currentSong,
      isPlaying,
      loop,
      shuffle,
      currentTime,
      duration,
      error,
      playSong,
      playQueue,
      togglePlay,
      next,
      prev,
      seek,
      toggleLoop,
      setLoopMode,
      toggleShuffle,
      clearQueue,
      speed,
      setSpeed,
      abLoop,
      cycleAbLoop,
      clearAbLoop,
      addToQueue,
      playNext,
      removeFromQueue,
      moveInQueue,
      jumpTo,
      sleepTimer,
      setSleepTimer,
      eqPreset,
      setEqPreset,
      eqNote,
    ],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}
