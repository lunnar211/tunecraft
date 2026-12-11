import { Mic } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PhaseShell } from "@/components/PhaseShell";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Voice — ${BRAND.name}`,
  description: "Sing in your own voice. Arrives in Phase 4.",
};

export default function VoicePage() {
  return (
    <AppShell>
      <PhaseShell
        icon={Mic}
        title="Sing in your voice"
        phase="Phase 4"
        what="Record 10 to 30 seconds of your own voice, pass a live consent check (you read a random sentence out loud), and hear your songs sung in your voice. Your voice is private, and you can delete it any time. Cloning real singers or other people is never allowed."
        now="Save song ideas on the Create page, and create your account so your voice profile has a home when Phase 4 arrives."
        nowHref="/auth/sign-up"
        nowLabel="Create your account"
      />
    </AppShell>
  );
}
