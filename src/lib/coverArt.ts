// Cover Art Maker: original artwork generated on a canvas
// from the song title, genre and mood — gradient, soft shapes
// and title text. Downloadable as PNG; can also be attached to
// the song in the Library (stored as a data URL on the device
// copy). No stock images, no copied art.
import type { Song } from "@/lib/ai/types";

const PALETTES: [string, string][] = [
  ["#7c5cff", "#ff6b6b"],
  ["#0ea5e9", "#7c5cff"],
  ["#f59e0b", "#ef4444"],
  ["#10b981", "#0ea5e9"],
  ["#ec4899", "#7c5cff"],
  ["#f97316", "#facc15"],
  ["#14b8a6", "#84cc16"],
  ["#6366f1", "#ec4899"],
];

function hashSeed(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function seededRandom(seed: number) {
  let state = seed || 1;
  return () => {
    state = (state * 1103515245 + 12345) >>> 0;
    return state / 4294967296;
  };
}

export function makeCoverArt(song: Song, size = 1024): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const seed = hashSeed(`${song.title}|${song.styleTags.join(",")}|${song.mood ?? ""}`);
  const random = seededRandom(seed);
  const [from, to] = PALETTES[seed % PALETTES.length];

  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  // Soft glowing circles.
  for (let i = 0; i < 14; i++) {
    const x = random() * size;
    const y = random() * size;
    const radius = 40 + random() * 220;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, "rgba(255,255,255,0.22)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sound-wave bars across the middle.
  const bars = 36;
  const barWidth = size / bars;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < bars; i++) {
    const wave =
      Math.abs(Math.sin(i * 0.55 + seed)) * 0.7 + random() * 0.3;
    const height = 30 + wave * size * 0.22;
    const x = i * barWidth + barWidth * 0.25;
    const y = size * 0.52 - height / 2;
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth * 0.5, height, barWidth * 0.25);
    ctx.fill();
  }

  // Title text (wrapped, max 3 lines).
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 18;
  const words = song.title.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  ctx.font = `700 ${Math.round(size * 0.075)}px Sora, Inter, sans-serif`;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > size * 0.84 && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
    if (lines.length === 3) break;
  }
  if (line && lines.length < 3) lines.push(line);
  lines.slice(0, 3).forEach((text, index) => {
    ctx.fillText(text, size / 2, size * 0.16 + index * size * 0.095);
  });

  // Style line + brand.
  ctx.shadowBlur = 10;
  ctx.font = `500 ${Math.round(size * 0.036)}px Inter, sans-serif`;
  const styleLine = [song.styleTags.slice(0, 3).join(" · "), song.language]
    .filter(Boolean)
    .join(" · ");
  if (styleLine) ctx.fillText(styleLine, size / 2, size * 0.86);
  ctx.font = `600 ${Math.round(size * 0.032)}px Inter, sans-serif`;
  ctx.fillText("Made with TuneCraft", size / 2, size * 0.93);

  return canvas;
}

export function downloadCoverArt(song: Song) {
  const canvas = makeCoverArt(song);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${song.title.replace(/[^\w\- ]+/g, "").trim() || "tunecraft"}-cover.png`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, "image/png");
}

/** Small data URL for attaching to the device copy of a song. */
export function coverArtDataUrl(song: Song): string {
  return makeCoverArt(song, 512).toDataURL("image/png");
}
