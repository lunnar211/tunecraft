// Honest placeholder page for a feature that arrives in a later
// phase. It says clearly what is coming, what you can do now,
// and never shows a button that looks working but does nothing.
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";

export function PhaseShell({
  icon: Icon,
  title,
  phase,
  what,
  now,
  nowHref,
  nowLabel,
}: {
  icon: LucideIcon;
  title: string;
  phase: string;
  what: string;
  now: string;
  nowHref: string;
  nowLabel: string;
}) {
  return (
    <div className="mx-auto max-w-2xl">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-brand text-white">
        <Icon className="h-7 w-7" aria-hidden />
      </span>
      <h1 className="mt-5 font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-2 inline-block rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted">
        Arrives in {phase}
      </p>
      <p className="mt-4 text-base leading-relaxed text-muted">{what}</p>
      <div className="mt-6 rounded-xl border border-border bg-surface p-5">
        <h2 className="font-semibold">What you can do now</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{now}</p>
        <Link
          href={nowHref}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gradient-brand px-4 py-2 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
        >
          {nowLabel}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
