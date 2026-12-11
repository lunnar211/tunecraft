// Saved song ideas, stored in localStorage on this device.
// Exposed as a tiny external store so components can read it
// with useSyncExternalStore (no effect-based state sync needed).
export type SavedIdea = { id: string; text: string; savedAt: string };

const STORAGE_KEY = "tunecraft-ideas";

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeIdeas(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// useSyncExternalStore requires getSnapshot to return a cached
// value: a fresh array on every call makes React re-render
// forever and crash the page. Cache the parsed list and only
// rebuild it when the stored string actually changes.
const EMPTY_IDEAS: SavedIdea[] = [];
let cachedRaw: string | null | undefined;
let cachedIdeas: SavedIdea[] = EMPTY_IDEAS;

export function getIdeas(): SavedIdea[] {
  if (typeof window === "undefined") return EMPTY_IDEAS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedIdeas;
    cachedRaw = raw;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedIdeas = Array.isArray(parsed)
      ? parsed.filter(
          (item): item is SavedIdea =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as SavedIdea).id === "string" &&
            typeof (item as SavedIdea).text === "string",
        )
      : EMPTY_IDEAS;
    return cachedIdeas;
  } catch {
    return EMPTY_IDEAS;
  }
}

/** Server snapshot: no saved ideas during prerender. */
export function getServerIdeas(): SavedIdea[] {
  return EMPTY_IDEAS;
}

export function saveIdea(text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  const next: SavedIdea[] = [
    { id: crypto.randomUUID(), text: trimmed, savedAt: new Date().toISOString() },
    ...getIdeas(),
  ];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or unavailable — the idea stays on screen.
  }
  emit();
}

export function deleteIdea(id: string): void {
  const next = getIdeas().filter((idea) => idea.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
  emit();
}
