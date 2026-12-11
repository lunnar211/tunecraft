// App shell: desktop left sidebar, mobile bottom tab bar, and a
// fixed bottom player bar. In Phase 1 the player bar shows an
// honest empty state — no fake play controls.
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  Home,
  Library,
  Mic,
  Moon,
  Music,
  PenLine,
  Plus,
  Settings,
  Sun,
  LogOut,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { useTheme } from "@/components/ThemeProvider";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/create", label: "Create", icon: Plus },
  { href: "/lyrics", label: "Lyrics", icon: PenLine },
  { href: "/library", label: "Library", icon: Library },
  { href: "/voice", label: "Voice", icon: Mic },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/settings", label: "Settings", icon: Settings },
];

function ThemeToggleButton() {
  const { toggleTheme } = useTheme();
  // Both icons are rendered; CSS shows the right one for the
  // current theme, so this button never depends on React state
  // for its appearance (no hydration mismatch).
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle light and dark theme"
      className="rounded-lg border border-border bg-surface p-2 text-muted transition-colors duration-200 hover:text-foreground"
    >
      <Sun className="hidden h-5 w-5 dark:block" aria-hidden />
      <Moon className="block h-5 w-5 dark:hidden" aria-hidden />
    </button>
  );
}

function AuthButton() {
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
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user?.email ?? null);
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  if (!loaded) return null;

  if (!isSupabaseConfigured()) {
    return (
      <Link
        href="/auth/sign-in"
        className="rounded-lg bg-gradient-brand px-4 py-2 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
      >
        Sign in
      </Link>
    );
  }

  if (!email) {
    return (
      <Link
        href="/auth/sign-in"
        className="rounded-lg bg-gradient-brand px-4 py-2 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
      >
        Sign in
      </Link>
    );
  }

  return (
    <span className="flex items-center gap-2">
      <span className="hidden max-w-40 truncate text-sm text-muted sm:inline" title={email}>
        {email}
      </span>
      <button
        type="button"
        onClick={async () => {
          const supabase = createClient();
          if (supabase) await supabase.auth.signOut();
          router.push("/");
          router.refresh();
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium transition-colors duration-200 hover:text-foreground"
        aria-label="Sign out"
      >
        <LogOut className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">Sign out</span>
      </button>
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-surface px-4 py-5 md:flex">
        <Link href="/" aria-label="TuneCraft home">
          <Logo />
        </Link>
        <nav className="mt-8 flex flex-col gap-1" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-200 ${
                  active
                    ? "bg-surface-2 text-foreground"
                    : "text-muted hover:bg-surface-2 hover:text-foreground"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-xl border border-border bg-surface-2 p-3 text-xs leading-relaxed text-muted">
          Song generation arrives in Phase 2. Your ideas are saved on this device until then.
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-background/90 px-4 py-3 backdrop-blur md:px-8">
          <Link href="/" className="md:hidden" aria-label="TuneCraft home">
            <Logo size={30} />
          </Link>
          <span className="hidden text-sm font-medium text-muted md:block">
            Phase 1 — design, accounts and database
          </span>
          <span className="flex items-center gap-2">
            <ThemeToggleButton />
            <AuthButton />
          </span>
        </header>

        <main className="flex-1 px-4 py-6 pb-40 md:px-8 md:py-8 md:pb-32">{children}</main>

        {/* Bottom player bar — honest empty state in Phase 1. */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
              <Music className="h-5 w-5" aria-hidden />
            </span>
            <p className="min-w-0 flex-1 truncate text-sm text-muted">
              No song playing yet — your songs will appear here in Phase 2.
            </p>
            <span className="shrink-0 rounded-full border border-border px-3 py-1 text-xs text-muted">
              Player · Phase 2
            </span>
          </div>

          {/* Mobile bottom tab bar */}
          <nav
            className="flex justify-around border-t border-border px-2 py-1 md:hidden"
            aria-label="Mobile"
          >
            {NAV.slice(0, 5).map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors duration-200 ${
                    active ? "text-foreground" : "text-muted"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}
