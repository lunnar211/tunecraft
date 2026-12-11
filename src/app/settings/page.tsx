// Settings — Phase 1. The theme switch works today. The account
// section shows your real sign-in state (or the setup notice
// when Supabase is not connected yet).
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Moon, Sun } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { InstallApp } from "@/components/InstallApp";
import { SetupNotice } from "@/components/SetupNotice";
import { useTheme } from "@/components/ThemeProvider";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Link from "next/link";

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  // When Supabase is not configured there is nothing to load.
  const [loaded, setLoaded] = useState(() => !isSupabaseConfigured());

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) {
        setEmail(data.user?.email ?? null);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Settings</h1>
        <p className="mt-2 text-muted">How the app looks. An account is optional — everything works without one.</p>

        <section className="mt-8 rounded-2xl border border-border bg-surface p-5 sm:p-6" aria-label="Appearance">
          <h2 className="font-display text-lg font-semibold">Appearance</h2>
          <p className="mt-1 text-sm text-muted">
            Dark is the studio look. Light is easier in bright daylight.
          </p>
          <button
            type="button"
            onClick={toggleTheme}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-4 w-4" aria-hidden /> Switch to light theme
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" aria-hidden /> Switch to dark theme
              </>
            )}
          </button>
        </section>

        <section className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:p-6" aria-label="Account">
          <h2 className="font-display text-lg font-semibold">Account</h2>
          {!isSupabaseConfigured() ? (
            <div className="mt-4">
              <SetupNotice />
            </div>
          ) : !loaded ? (
            <p className="mt-4 text-sm text-muted">Loading…</p>
          ) : email ? (
            <div className="mt-4">
              <p className="text-sm">
                Signed in as <strong>{email}</strong>
              </p>
              <button
                type="button"
                onClick={async () => {
                  const supabase = createClient();
                  if (supabase) await supabase.auth.signOut();
                  router.refresh();
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-medium transition-colors duration-200 hover:text-foreground"
              >
                <LogOut className="h-4 w-4" aria-hidden />
                Sign out
              </button>
            </div>
          ) : (
            <div className="mt-4">
              <p className="text-sm text-muted">
                You are using TuneCraft without an account — that is fully
                supported. Songs, playlists and downloads are saved on this
                device. Sign in with Google only if you want account sync
                later.
              </p>
              <Link
                href="/auth/sign-in"
                className="mt-4 inline-block rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
              >
                Sign in (optional)
              </Link>
            </div>
          )}
        </section>

        <section className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:p-6" aria-label="Install app">
          <h2 className="font-display text-lg font-semibold">Install the app</h2>
          <p className="mb-4 mt-1 text-sm text-muted">
            TuneCraft works as an app on your phone — same songs, one tap
            from your home screen.
          </p>
          <InstallApp />
        </section>

        <section className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:p-6" aria-label="About">
          <h2 className="font-display text-lg font-semibold">About</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            TuneCraft — craft your tune. AI song generation in many
            languages, sing-it-yourself voice songs, lyrics writer,
            library, downloads, and free music lessons with a playable
            piano, beat maker and tuner.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
