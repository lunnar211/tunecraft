// /coach — Voice Coach + AI Instructor. Free, no login:
// daily warm-up, live pitch practice with scoring, range
// finder, 7/14/30-day practice plans, an AI instructor chat
// that uses your practice stats, and simple-English guides.
import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import {
  PitchPractice,
  RangeFinder,
  WarmUp,
} from "@/components/coach/CoachTools";
import {
  CoachGuides,
  CoachStatsBar,
  InstructorChat,
  PracticePlans,
} from "@/components/coach/CoachPlansChat";
import { AiListening } from "@/components/studio/StudioTools";

export const metadata: Metadata = {
  title: "Voice Coach + AI Instructor — TuneCraft",
  description:
    "Improve your singing voice free: daily warm-up, live pitch practice with scoring, vocal range finder, 7/14/30-day practice plans and an AI singing instructor. No login needed.",
};

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mt-6 scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id={`${id}-title`} className="font-display text-xl font-semibold">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

const CONTENTS = [
  ["warm-up", "Daily warm-up"],
  ["pitch", "Live pitch practice"],
  ["range", "Range finder"],
  ["plans", "Practice plans"],
  ["singing-feedback", "Singing feedback"],
  ["instructor", "AI Instructor"],
  ["guides", "Voice guides"],
] as const;

export default function CoachPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Voice Coach + AI Instructor
        </h1>
        <p className="mt-2 leading-relaxed text-muted">
          Improve your singing voice step by step — warm up, practise
          pitch live with your microphone, find your range, follow a
          daily plan, and ask your AI instructor anything. Free, no
          login needed. Progress saves on this device.
        </p>

        <CoachStatsBar />

        <nav aria-label="Coach contents" className="mt-5 flex flex-wrap gap-2">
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

        <Section id="warm-up" title="Daily warm-up">
          <WarmUp />
        </Section>

        <Section id="pitch" title="Live pitch practice">
          <PitchPractice />
        </Section>

        <Section id="range" title="Range finder">
          <RangeFinder />
        </Section>

        <Section id="plans" title="Practice plans">
          <PracticePlans />
        </Section>

        <Section id="singing-feedback" title="AI singing feedback">
          <AiListening
            mode="singing"
            title="Record yourself singing 🎤"
            blurb="Sing 20-60 seconds of any song you love. The AI listens kindly and gives simple feedback: your strengths, and exact exercises to practise next. Free, no login."
            recordLabel="Record my singing"
            maxRecordSeconds={60}
            actionLabel="Get singing feedback"
          />
        </Section>

        <Section id="instructor" title="AI Instructor">
          <InstructorChat />
        </Section>

        <Section id="guides" title="Voice guides">
          <CoachGuides />
        </Section>
      </div>
    </AppShell>
  );
}
