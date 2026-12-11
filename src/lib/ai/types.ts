// TuneCraft Phase 2 — shared types for AI lyrics and song generation.
// One shape is used by the server routes, the database rows, and the
// browser player, so a song works the same everywhere it appears.

export type SongStatus = "queued" | "generating" | "saving" | "ready" | "failed";

export type SongVoice = "male" | "female" | "duet" | "choir";

/** A song, whether it lives in Supabase or only on this device. */
export type Song = {
  id: string;
  title: string;
  /** The one-line idea (simple mode) or the prompt sent to the generator. */
  prompt: string;
  lyrics: string;
  language: string;
  styleTags: string[];
  mood: string | null;
  voice: SongVoice | null;
  tempo: number | null;
  songKey: string | null;
  durationSeconds: number | null;
  instrumental: boolean;
  status: SongStatus;
  /** Direct audio URL from the music provider (may expire). */
  audioUrl: string | null;
  /** Supabase Storage path, when the audio was copied into the library. */
  audioPath: string | null;
  /** IndexedDB key for an audio file imported from this device. */
  localAudioId?: string | null;
  /** Original imported file name/type, for honest download labels. */
  localFileName?: string | null;
  localMimeType?: string | null;
  coverUrl: string | null;
  /** Synced lyrics in LRC format, when the provider supplies them. */
  lrc: string | null;
  providerTaskId: string | null;
  /** Human-readable error when status is "failed". Never a raw stack trace. */
  error: string | null;
  isFavorite: boolean;
  isPublic: boolean;
  createdAt: string;
  /** "db" = saved in Supabase, "local" = only on this device. */
  source: "db" | "local";
};

export type SongGenerationInput = {
  mode: "simple" | "custom";
  /** Simple mode: one line describing the song. */
  idea: string;
  title?: string;
  lyrics?: string;
  styleTags?: string[];
  /** Chosen genres (also merged into styleTags for storage). */
  genres?: string[];
  /** Chosen instruments; they go into the provider caption. */
  instruments?: string[];
  mood?: string;
  language: string;
  voice?: SongVoice;
  tempo?: number;
  songKey?: string;
  /** Seconds. The provider may clamp this to its own limits. */
  durationSeconds?: number;
  instrumental?: boolean;
  /** Two versions per request, when the provider supports it. */
  twoVersions?: boolean;
  seed?: number;
};

export type LyricsInput = {
  topic: string;
  genre: string;
  mood: string;
  language: string;
  /** "short" | "medium" | "long" — number of verses, not exact lines. */
  length: "short" | "medium" | "long";
};

export type LyricsOutput = {
  title: string;
  styleTags: string[];
  /** Structured lyrics with [Intro] [Verse] [Chorus] [Bridge] [Outro] tags. */
  content: string;
};

export type LyricsAction =
  | "rewrite"
  | "rhyme"
  | "simplify"
  | "translate"
  | "extend"
  | "rhymes"
  | "titles"
  | "chorus"
  | "hooks";

