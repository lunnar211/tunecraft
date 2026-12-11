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

export function getIdeas(): SavedIdea[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedIdea[]) : [];
  } catch {
    return [];
  }
}

/** Server snapshot: no saved ideas during prerender. */
export function getServerIdeas(): SavedIdea[] {
  return [];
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
