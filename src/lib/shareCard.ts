// Portrait share-card PNG (1080x1350) for WhatsApp/Instagram.
// Generated on-device with canvas; no upload, no account.
import type { Song } from "@/lib/ai/types";
import { isLocalImportedSong } from "@/lib/localAudio";

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/…?$/, "")}…`;
  }
  return lines.length ? lines : ["Untitled song"];
}

export function downloadShareCard(song: Song): boolean {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;

    const gradient = ctx.createLinearGradient(0, 0, 1080, 1350);
    gradient.addColorStop(0, "#5b3df0");
    gradient.addColorStop(0.55, "#9333ea");
    gradient.addColorStop(1, "#f43f5e");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1080, 1350);

    // Decorative circles + equalizer bars.
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.arc(930, 150, 240, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(90, 1180, 300, 0, Math.PI * 2); ctx.fill();
    const bars = [90, 170, 120, 230, 150, 260, 110, 190, 140, 220, 100, 160];
    bars.forEach((height, index) => {
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      const x = 110 + index * 74;
      ctx.beginPath();
      ctx.roundRect(x, 760 - height, 42, height, 21);
      ctx.fill();
    });

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.font = "700 44px system-ui, sans-serif";
    ctx.fillText("♪ TuneCraft", 90, 130);
    ctx.font = "500 34px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(isLocalImportedSong(song) ? "In my TuneCraft library" : "Made with TuneCraft", 90, 190);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 88px system-ui, sans-serif";
    const titleLines = wrapText(ctx, song.title, 900, 3);
    titleLines.forEach((line, index) => ctx.fillText(line, 90, 360 + index * 104));

    const meta = [
      song.language,
      ...song.styleTags,
      song.mood,
      song.durationSeconds
        ? `${Math.floor(song.durationSeconds / 60)}:${String(Math.round(song.durationSeconds % 60)).padStart(2, "0")}`
        : null,
    ].filter(Boolean).join("  ·  ");
    ctx.font = "500 40px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    wrapText(ctx, meta, 900, 2).forEach((line, index) =>
      ctx.fillText(line, 90, 840 + index * 54),
    );

    ctx.font = "600 38px system-ui, sans-serif";
    ctx.fillText("Free AI songs — no login needed", 90, 1160);
    ctx.font = "500 36px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText("tunecraft-iota.vercel.app", 90, 1220);

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${song.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "tunecraft-song"}-share-card.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch {
    return false;
  }
}
