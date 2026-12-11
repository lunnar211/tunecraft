import { AppShell } from "@/components/AppShell";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Privacy — ${BRAND.name}`,
  description: `The short, plain-English privacy policy for ${BRAND.name}.`,
};

export default function PrivacyPage() {
  return (
    <AppShell>
      <article className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Privacy policy
        </h1>
        <p className="mt-2 text-sm text-muted">Last updated: 11 December 2026. Written in plain English.</p>

        <section className="mt-8 space-y-6 text-sm leading-relaxed text-muted">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">1. What we collect</h2>
            <p className="mt-1">
              When you create an account we store your email address and a profile (your display
              name, if you add one). When you save song ideas or lyrics, we store them so you can
              find them again. In Phase 1, song ideas are saved on your own device only.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">2. What we do not collect</h2>
            <p className="mt-1">
              We do not sell your data. We do not show ads. We do not track you across other
              websites.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">3. Your voice</h2>
            <p className="mt-1">
              Voice features arrive in Phase 4. Your voice sample is private to your account. You
              can delete your voice and all voice data at any time from the Voice page.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">4. Who can see your songs</h2>
            <p className="mt-1">
              Only you can see your songs and lyrics, unless you choose to make a song public.
              Public songs can be seen on the Explore page and through their share link.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">5. Where data lives</h2>
            <p className="mt-1">
              Accounts and data are stored with Supabase (database and sign-in) and the website is
              hosted on Vercel. Both are trusted services with their own privacy policies.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">6. Your choices</h2>
            <p className="mt-1">
              You can change your display name, delete your saved songs and lyrics, and delete
              your account by contacting us. Deleting your account removes your profile, songs and
              lyrics.
            </p>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">7. Contact</h2>
            <p className="mt-1">
              Questions about privacy? Use the contact details on the {BRAND.name} website footer
              or in the app settings.
            </p>
          </div>
        </section>
      </article>
    </AppShell>
  );
}
