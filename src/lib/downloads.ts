// Download helpers shared by /create and /library.
// MP3s are fetched as a blob so they save as a real file; when
// the fetch is blocked (e.g. CORS on a provider URL) the audio
// is opened in a new tab instead, so the user can still save it.
import type { Song } from "@/lib/ai/types";

function safeFileName(title: string, ext: string): string {
  const base =
    title
      .trim()
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, " ")
      .trim() || "song";
  return `${base}.${ext}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(filename: string, text: string, mime = "text/plain"): void {
  downloadBlob(new Blob([text], { type: `${mime};charset=utf-8` }), filename);
}

/**
 * Fresh playable/downloadable URL for a song. DB songs with a
 * stored copy use the signed stream URL (the provider URL may
 * have expired); everything else uses the provider URL.
 */
export async function resolveAudioUrl(song: Song): Promise<string | null> {
  if (song.source === "db" && song.audioPath) {
    try {
      const res = await fetch(`/api/songs/${song.id}/stream`);
      if (res.ok) {
        const data = (await res.json()) as { url?: unknown };
        if (typeof data.url === "string" && data.url) return data.url;
      }
    } catch {
      // Fall through to the provider URL below.
    }
  }
  return song.audioUrl;
}

export type Mp3DownloadResult = "saved" | "opened" | "failed";

/**
 * Real audio format of a song, from its URL/path. The free HF
 * engine returns WAV; deAPI returns MP3. Never mislabel one as
 * the other.
 */
export function audioExtension(song: Song): "wav" | "mp3" {
  const source = `${song.audioPath ?? ""} ${song.audioUrl ?? ""}`;
  return /\.wav(\?|\s|$)/i.test(source) ? "wav" : "mp3";
}

/** Button label that matches the real file format. */
export function downloadAudioLabel(song: Song): string {
  return `Download ${audioExtension(song).toUpperCase()}`;
}

/** Download the audio file. Returns how it ended, honestly. */
export async function downloadMp3(song: Song): Promise<Mp3DownloadResult> {
  const url = await resolveAudioUrl(song);
  if (!url) return "failed";
  const filename = safeFileName(song.title, audioExtension(song));
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Audio download failed (${res.status}).`);
    const blob = await res.blob();
    downloadBlob(blob, filename);
    return "saved";
  } catch {
    window.open(url, "_blank", "noopener");
    return "opened";
  }
}

export function downloadLyricsTxt(song: Song): void {
  downloadTextFile(safeFileName(song.title, "txt"), song.lyrics || "");
}

export function downloadLrc(song: Song): void {
  if (!song.lrc) return;
  downloadTextFile(safeFileName(song.title, "lrc"), song.lrc);
}
