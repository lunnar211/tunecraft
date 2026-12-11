import { AppShell } from "@/components/AppShell";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Terms — ${BRAND.name}`,
  description: `The short, plain-English terms for using ${BRAND.name}.`,
};

export default function TermsPage() {
  return (
    <AppShell>
      <article className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Terms of use
        </h1>
        <p className="mt-2 text-sm text-muted">Last updated: 11 December 2026. Written in plain English.</p>

        <section className="mt-8 space-y-6 text-sm leading-relaxed text-muted">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">1. What TuneCraft is</h2>
            <p className="mt-1">
              {BRAND.name} is an AI music studio. You write song ideas and lyrics, and the app
              helps you turn them into songs. Song generation arrives in Phase 2.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">2. Your songs are yours</h2>
            <p className="mt-1">
              Songs and lyrics you create in your account belong to you. They are private by
              default. Only songs you choose to make public can be seen by other people.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">3. Original work only</h2>
            <p className="mt-1">
              Write original lyrics only. Do not paste in lyrics from existing songs, and do not
              ask the app to copy a real artist&apos;s song or style. AI output is labelled as
              AI-generated when you download it.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">4. No copying real voices</h2>
            <p className="mt-1">
              You may only use your own voice in {BRAND.name}. Do not upload another person&apos;s
              voice, and do not try to imitate a named real singer. Voice features need your own
              live consent, and you can delete your voice data at any time.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">5. Use it fairly</h2>
            <p className="mt-1">
              Do not misuse the service: no spam, no harmful content, no attempts to break the
              app or use up the shared free limits. We may limit or close accounts that do.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">6. Free service, as it is</h2>
            <p className="mt-1">
              {BRAND.name} is built on free tiers and is provided &quot;as is&quot;. We work to
              keep it running, but we cannot promise it will never be down or that a feature will
              arrive on a fixed date.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">7. Changes</h2>
            <p className="mt-1">
              These terms may change as new phases are added. Big changes will be noted here.
            </p>
          </div>
        </section>
      </article>
    </AppShell>
  );
}
