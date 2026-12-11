// /studio — Premium Studio: pro music tools built on free AI
// resources. AI Song Doctor (Gemini listening), voice idea to
// lyrics (Groq Whisper), DJ voiceover (Groq Orpheus TTS) and
// mastering presets (browser-rendered). Free, no login needed.
import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import {
  AiListening,
  DjVoiceover,
  Mastering,
  VoiceIdeaLyrics,
} from "@/components/studio/StudioTools";

export const metadata: Metadata = {
  title: "Premium Studio — TuneCraft",
  description:
    "Free premium music tools: AI Song Doctor feedback, voice idea to full lyrics, DJ intro voiceover and mastering presets. No login needed.",
};

function Section({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="mt-6 scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      {children}
    </section>
  );
}

const CONTENTS = [
  ["song-doctor", "AI Song Doctor"],
  ["voice-idea", "Voice idea → lyrics"],
  ["voiceover", "DJ voiceover"],
  ["mastering", "Mastering"],
] as const;

export default function StudioPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Premium Studio ✨
        </h1>
        <p className="mt-2 leading-relaxed text-muted">
          Pro tools other sites charge for — here they run on free AI
          resources, so they stay free for you. No login needed.
        </p>

        <nav aria-label="Studio contents" className="mt-5 flex flex-wrap gap-2">
          {CONTENTS.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium transition-colors duration-200 hover:text-foreground"
            >
              {label}
            </a>
          ))}
        </nav>

        <Section id="song-doctor">
          <AiListening
            mode="song"
            title="AI Song Doctor 🩺"
            blurb="Upload or record a song clip. The AI listens and tells you the genre, mood and tempo feel, what is strong, and exactly how to make it better."
            recordLabel="Record a clip"
            maxRecordSeconds={60}
            actionLabel="Ask Song Doctor"
          />
        </Section>

        <Section id="voice-idea">
          <VoiceIdeaLyrics />
        </Section>

        <Section id="voiceover">
          <DjVoiceover />
        </Section>

        <Section id="mastering">
          <Mastering />
        </Section>

        <p className="mt-6 text-xs leading-relaxed text-muted">
          Honest notes: AI listening and voice tools run on free quotas,
          so at busy times they may ask you to retry in a few minutes.
          Mastering runs fully on your device. Only upload audio you
          made or have rights to use.
        </p>
      </div>
    </AppShell>
  );
}
