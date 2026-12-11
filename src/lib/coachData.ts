// Voice Coach practice data, saved on this device (no login).
// Scores, streak, vocal range and practice-plan progress live in
// localStorage and are shared with the AI Instructor for
// personal feedback. Same cached-snapshot store pattern as the
// other device stores — safe with useSyncExternalStore and
// corrupted storage.
"use client";

export type CoachData = {
  sessions: number;
  lastScore: number | null;
  bestScore: number | null;
  bestStreak: number;
  rangeLowMidi: number | null;
  rangeHighMidi: number | null;
  /** planId -> completed day numbers */
  planProgress: Record<string, number[]>;
  activePlanId: string | null;
};

const STORAGE_KEY = "tunecraft-coach";
const EMPTY: CoachData = {
  sessions: 0,
  lastScore: null,
  bestScore: null,
  bestStreak: 0,
  rangeLowMidi: null,
  rangeHighMidi: null,
  planProgress: {},
  activePlanId: null,
};

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedData: CoachData = EMPTY;

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeCoach(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseCoachData(raw: string | null): CoachData {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) return EMPTY;
    const record = parsed as Record<string, unknown>;
    const progress: Record<string, number[]> = {};
    if (
      typeof record.planProgress === "object" &&
      record.planProgress !== null
    ) {
      for (const [planId, days] of Object.entries(
        record.planProgress as Record<string, unknown>,
      )) {
        if (Array.isArray(days)) {
          progress[planId] = days.filter(
            (day): day is number =>
              typeof day === "number" && Number.isFinite(day),
          );
        }
      }
    }
    return {
      sessions: asNumber(record.sessions) ?? 0,
      lastScore: asNumber(record.lastScore),
      bestScore: asNumber(record.bestScore),
      bestStreak: asNumber(record.bestStreak) ?? 0,
      rangeLowMidi: asNumber(record.rangeLowMidi),
      rangeHighMidi: asNumber(record.rangeHighMidi),
      planProgress: progress,
      activePlanId:
        typeof record.activePlanId === "string" ? record.activePlanId : null,
    };
  } catch {
    return EMPTY;
  }
}

export function getCoachData(): CoachData {
  if (typeof window === "undefined") return EMPTY;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedData = parseCoachData(raw);
  }
  return cachedData;
}

export function getServerCoachData(): CoachData {
  return EMPTY;
}

function save(next: CoachData) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full/blocked — practice still works this session.
  }
  cachedRaw = undefined;
  emit();
}

/** Record a finished pitch-practice session. */
export function recordPitchSession(score: number, streak: number) {
  const data = getCoachData();
  save({
    ...data,
    sessions: data.sessions + 1,
    lastScore: score,
    bestScore: Math.max(data.bestScore ?? 0, score),
    bestStreak: Math.max(data.bestStreak, streak),
  });
}

/** Save the measured vocal range (MIDI numbers). */
export function saveRange(lowMidi: number, highMidi: number) {
  const data = getCoachData();
  save({
    ...data,
    rangeLowMidi: Math.min(lowMidi, highMidi),
    rangeHighMidi: Math.max(lowMidi, highMidi),
  });
}

export function setActivePlan(planId: string | null) {
  save({ ...getCoachData(), activePlanId: planId });
}

/** Tick/untick one day of a practice plan. */
export function togglePlanDay(planId: string, day: number) {
  const data = getCoachData();
  const done = new Set(data.planProgress[planId] ?? []);
  if (done.has(day)) done.delete(day);
  else done.add(day);
  save({
    ...data,
    activePlanId: planId,
    planProgress: {
      ...data.planProgress,
      [planId]: [...done].sort((a, b) => a - b),
    },
  });
}

/** Friendly voice-type estimate from range (labelled estimate). */
export function voiceTypeEstimate(
  lowMidi: number,
  highMidi: number,
): string {
  const mid = (lowMidi + highMidi) / 2;
  if (mid < 53) return "Bass / deep voice (estimate)";
  if (mid < 57) return "Baritone (estimate)";
  if (mid < 62) return "Tenor / alto range (estimate)";
  if (mid < 67) return "Mezzo-soprano (estimate)";
  return "Soprano (estimate)";
}
