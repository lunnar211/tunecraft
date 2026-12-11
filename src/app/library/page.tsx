import { Library } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PhaseShell } from "@/components/PhaseShell";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Library — ${BRAND.name}`,
  description: "Your songs will live here once Phase 2 generation is ready.",
};

export default function LibraryPage() {
  return (
    <AppShell>
      <PhaseShell
        icon={Library}
        title="Your library"
        phase="Phase 2"
        what="Your songs will live here once Phase 2 generation is ready — with search, filters, favourites, rename and delete. Songs are private by default; only songs you choose to make public can be seen by others."
        now="Save song ideas on the Create page. When your first song is generated, it will appear here automatically."
        nowHref="/create"
        nowLabel="Save a song idea"
      />
    </AppShell>
  );
}
