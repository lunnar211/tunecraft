import { Compass } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PhaseShell } from "@/components/PhaseShell";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Explore — ${BRAND.name}`,
  description: "Discover songs other people made public. Arrives in Phase 5.",
};

export default function ExplorePage() {
  return (
    <AppShell>
      <PhaseShell
        icon={Compass}
        title="Explore"
        phase="Phase 5"
        what="Explore will show only songs their owners chose to make public. There are no songs here yet, because no songs have been generated yet — and we will never show fake sample songs as if they were made by this app."
        now="Be one of the first to make a song: save your idea on the Create page, and it will be ready to generate in Phase 2."
        nowHref="/create"
        nowLabel="Save a song idea"
      />
    </AppShell>
  );
}
