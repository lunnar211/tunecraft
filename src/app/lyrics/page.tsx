import { PenLine } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PhaseShell } from "@/components/PhaseShell";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Lyrics — ${BRAND.name}`,
  description: "Write lyrics with AI. Arrives in Phase 2.",
};

export default function LyricsPage() {
  return (
    <AppShell>
      <PhaseShell
        icon={PenLine}
        title="Lyrics writer"
        phase="Phase 2"
        what="The AI lyrics writer turns a topic, genre and mood into structured lyrics — with a title, style tags and sections like Verse and Chorus. You will be able to rewrite any line, make it rhyme better, make it simpler, or translate it."
        now="Until then, write your song idea on the Create page and save it. Your saved ideas will be here, ready to turn into lyrics, when Phase 2 is ready."
        nowHref="/create"
        nowLabel="Save a song idea"
      />
    </AppShell>
  );
}
