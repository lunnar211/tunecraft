import Link from "next/link";
import {
  Download,
  Languages,
  Library,
  Mic,
  Music,
  PenLine,
  Sparkles,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { PromptBox } from "@/components/PromptBox";
import { ForYou } from "@/components/ForYou";
import { BrowseCards } from "@/components/BrowseCards";
import { RecentlyPlayed } from "@/components/RecentlyPlayed";
import { PlayerProvider } from "@/lib/player";
import { PlayerBar } from "@/components/PlayerBar";
import { DailyChallenge, RadioStations } from "@/components/DiscoveryTools";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";
import { BRAND } from "@/lib/brand";

const FEATURES = [
  {
    icon: PenLine,
    title: "AI lyrics writer",
    text: "Give a topic, genre and mood — get structured lyrics with a title and style tags. Rewrite any line, rhyme better, or translate.",
    phase: "Live now",
  },
  {
    icon: Music,
    title: "Song generation",
    text: "Turn one line of text into a full song — verses, chorus, style, mood, language and voice, your way.",
    phase: "Live now",
  },
  {
    icon: Library,
    title: "Library, playlists and player",
    text: "Liked Songs, playlists you can save as a file, recently played, search, queue, sleep timer and equalizer — no account needed.",
    phase: "Live now",
  },
  {
    icon: Languages,
    title: "Nepali, Hindi, English and more",
    text: "Write and sing in the language you think in. Lyrics and songs work across Nepali, Hindi, English and other languages.",
    phase: "Live now",
  },
  {
    icon: Mic,
    title: "Sing it, AI makes the song",
    text: "Record or upload your own singing and TuneCraft turns it into a full produced song in any style — folk, pop, EDM and more.",
    phase: "Live now",
  },
  {
    icon: Download,
    title: "Download your songs",
    text: "Save your finished songs as audio files, plus lyrics as TXT and synced LRC. Your songs are private by default.",
    phase: "Live now",
  },
];

const FAQS = [
  {
    q: "Is TuneCraft free?",
    a: "Yes. TuneCraft is built on free tiers only. If anything ever needs payment, we will say so clearly first.",
  },
  {
    q: "Do I need an account?",
    a: "No. Creating songs, voice songs, lyrics, playlists, Liked Songs, downloads and lessons all work without signing in. Your songs and playlists are saved on your device, and you can export playlists as a file. Signing in with Google is optional, for account sync later. Songs are unlimited; when the free engines are busy, your song waits in line and starts automatically.",
  },
  {
    q: "Can I generate a song right now?",
    a: "Yes — describe your song on the Create page and press Generate. It usually takes a minute or two, then the song plays in your library and you can download the MP3.",
  },
  {
    q: "Which languages can I use?",
    a: "Many languages — Nepali, Hindi, English, Maithili, Bhojpuri, Newari, Bengali, Tamil, Spanish, Japanese and more. The whole site is in simple English so it is easy to follow.",
  },
  {
    q: "Who owns the songs I make?",
    a: "You do. Your songs are private by default. Only songs you choose to make public can be seen by others.",
  },
  {
    q: "Can TuneCraft copy a real singer's voice?",
    a: "No. TuneCraft only works with your own voice, with your own live consent. Cloning real singers or other people is not allowed.",
  },
];

export default function Home() {
  return (
    <PlayerProvider>
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" aria-label={`${BRAND.name} home`}>
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted md:flex" aria-label="Landing">
            <a href="#features" className="transition-colors duration-200 hover:text-foreground">
              Features
            </a>
            <a href="#how" className="transition-colors duration-200 hover:text-foreground">
              How it works
            </a>
            <a href="#faq" className="transition-colors duration-200 hover:text-foreground">
              FAQ
            </a>
          </nav>
          <span className="flex items-center gap-2">
            <Link
              href="/create"
              className="hidden rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium transition-colors duration-200 hover:text-foreground sm:inline-block"
            >
              Create a song
            </Link>
            <Link
              href="/auth/sign-in"
              title="Optional — everything works without an account"
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-muted transition-colors duration-200 hover:text-foreground"
            >
              Sign in (optional)
            </Link>
          </span>
        </div>
      </header>

      <main className="flex-1 pb-36">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:pt-24">
          <p className="text-sm font-semibold uppercase tracking-widest text-gradient">
            AI music studio
          </p>
          <h1 className="mx-auto mt-4 max-w-3xl font-display text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
            Craft your tune.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg leading-relaxed text-muted">
            {BRAND.name} turns one line of text into a song you can hear, keep and share — in
            Nepali, Hindi, English and more.
          </p>
          <div className="mt-8">
            <PromptBox />
          </div>
          <p className="mt-4 text-xs text-muted">
            No account needed — every feature works free, right away. No fake
            demo songs: every song is made for you when you press Generate.
          </p>
        </section>

        {/* Recently played + browse + for you */}
        <section className="mx-auto max-w-6xl px-4 pb-4">
          <RecentlyPlayed />
          <DailyChallenge />
          <RadioStations />
          <h2 className="mt-10 font-display text-2xl font-bold tracking-tight">
            Browse
          </h2>
          <div className="mt-4">
            <BrowseCards compact />
          </div>
          <div className="mt-10">
            <ForYou />
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
          <h2 className="text-center font-display text-3xl font-bold tracking-tight">
            Everything you need to make music
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-muted">
            Built step by step. Each feature is labelled with the phase it arrives in — nothing
            is promised before it is real.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text, phase }) => (
              <article
                key={title}
                className="rounded-2xl border border-border bg-surface p-6 transition-colors duration-200 hover:border-violet-accent/60"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-brand text-white">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 font-display text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
                <p className="mt-3 inline-block rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted">
                  {phase}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="border-y border-border bg-surface/50">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="text-center font-display text-3xl font-bold tracking-tight">
              How it works
            </h2>
            <ol className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-3">
              {[
                {
                  step: "1",
                  title: "Describe your song",
                  text: "Write one line — a feeling, a story, a style. Pick a language and a mood.",
                },
                {
                  step: "2",
                  title: "TuneCraft writes and sings it",
                  text: "AI writes the lyrics and sings them in the style, mood and language you chose.",
                },
                {
                  step: "3",
                  title: "Keep it, download it, share it",
                  text: "Your song lives in your library. Download the MP3 or share a link with friends.",
                },
              ].map(({ step, title, text }) => (
                <li key={step} className="rounded-2xl border border-border bg-surface p-6">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-brand font-display text-lg font-bold text-white">
                    {step}
                  </span>
                  <h3 className="mt-4 font-display text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-center text-sm text-muted">
              All three steps work today — write it, generate it, keep it.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-16">
          <h2 className="text-center font-display text-3xl font-bold tracking-tight">
            Questions, answered simply
          </h2>
          <div className="mt-8 space-y-3">
            {FAQS.map(({ q, a }) => (
              <details
                key={q}
                className="group rounded-xl border border-border bg-surface px-5 py-4"
              >
                <summary className="cursor-pointer list-none font-medium">
                  <span className="flex items-center justify-between gap-4">
                    {q}
                    <Sparkles
                      className="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-45"
                      aria-hidden
                    />
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final call to action */}
        <section className="mx-auto max-w-6xl px-4 pb-20">
          <div className="rounded-3xl bg-gradient-brand px-6 py-12 text-center text-white">
            <h2 className="font-display text-3xl font-bold tracking-tight">Craft your tune.</h2>
            <p className="mx-auto mt-3 max-w-md text-white/85">
              Start with one line today. Write lyrics now — your ideas are saved for when songs
              return.
            </p>
            <Link
              href="/create"
              className="mt-6 inline-block rounded-xl bg-white px-6 py-3 text-sm font-semibold text-[#5b3df0] transition-opacity duration-200 hover:opacity-90"
            >
              Write your first idea
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:flex-row">
          <span>
            © 2026 {BRAND.name} — {BRAND.tagline} Created and owned by Dipesh Karki from Nepal.
          </span>
          <span className="flex gap-6">
            <Link href="/terms" className="transition-colors duration-200 hover:text-foreground">
              Terms
            </Link>
            <Link href="/privacy" className="transition-colors duration-200 hover:text-foreground">
              Privacy
            </Link>
            <Link href="/explore" className="transition-colors duration-200 hover:text-foreground">
              Explore
            </Link>
            <a
              href="https://www.youtube.com/@TuneCraftMusicNP"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors duration-200 hover:text-foreground"
            >
              TuneCraft Music on YouTube
            </a>
          </span>
        </div>
      </footer>

      {/* Player so Recently Played / queue work on the home page too */}
      <KeyboardShortcuts />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface">
        <PlayerBar />
      </div>
    </div>
    </PlayerProvider>
  );
}
