// "My Style" presets, stored in localStorage on this device.
// A preset is a saved combination of genre + instruments +
// mood + voice + language that applies in one tap on Create.
// Honest label: these are style presets, not voice personas —
// they do not clone or remember anyone's voice.
export type StylePreset = {
  id: string;
  name: string;
  genres: string[];
  instruments: string[];
  mood: string;
  voice: string;
  language: string;
  createdAt: string;
};

const STORAGE_KEY = "tunecraft-style-presets";

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribePresets(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Cached snapshot for useSyncExternalStore (a fresh array on
// every call would re-render forever and crash the page).
const EMPTY: StylePreset[] = [];
let cachedRaw: string | null | undefined;
let cachedPresets: StylePreset[] = EMPTY;

export function getPresets(): StylePreset[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedPresets;
    cachedRaw = raw;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedPresets = Array.isArray(parsed)
      ? parsed.filter(
          (item): item is StylePreset =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as StylePreset).id === "string" &&
            typeof (item as StylePreset).name === "string" &&
            Array.isArray((item as StylePreset).genres) &&
            Array.isArray((item as StylePreset).instruments),
        )
      : EMPTY;
    return cachedPresets;
  } catch {
    return EMPTY;
  }
}

export function getServerPresets(): StylePreset[] {
  return EMPTY;
}

function writePresets(next: StylePreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or unavailable — preset stays unsaved.
  }
  emit();
}

export function savePreset(
  preset: Omit<StylePreset, "id" | "createdAt">,
): StylePreset {
  const saved: StylePreset = {
    ...preset,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  writePresets([saved, ...getPresets()]);
  return saved;
}

export function deletePreset(id: string): void {
  writePresets(getPresets().filter((preset) => preset.id !== id));
}
