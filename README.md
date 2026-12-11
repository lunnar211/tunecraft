# TuneCraft — Craft your tune.

TuneCraft is an AI music studio. Write lyrics, generate songs, and sing in your own voice — all in one place. It works in Nepali, Hindi, English and more.

This is **Phase 2**: AI lyrics writer (live with a key), player, library and MP3 download (built). Song generation is honestly **not available yet** — see below.

**Live site:** https://tunecraft-eycdntbf6-dipeshkarki8292-3476s-projects.vercel.app
**Tech:** Next.js 16 + React 19 + TypeScript + Tailwind CSS v4, Supabase Auth, Framer Motion, lucide-react. Hosted on Vercel (free tier).

> Note: `tunecraft.vercel.app` is a different site (a music shop) and is NOT this app. This app lives at the long URL above.

## What is in Phase 1

- Landing page with a working prompt box — type a song idea and it takes you to Create with the idea carried over.
- Sign-in and sign-up with email + password and Google. Sign-out. Session refresh.
- Create page: your idea is saved on your device (localStorage). (Phase 2 rebuilt it with Simple/Custom modes, AI lyrics and the honest song-generation notice — see below.)
- Lyrics, Library, Voice, Explore and Settings pages: honest pages that say what arrives in the next phase and what you can do now.
- Bottom player bar with an honest empty state ("No song playing yet").
- Terms and Privacy pages in plain English.
- Dark studio look (light theme toggle included), mobile bottom tab bar, keyboard navigation and reduced-motion support.
- Database: `profiles`, `songs`, `lyrics_drafts` tables with Row Level Security. See `supabase/migrations/0001_init.sql`.

## What is in Phase 2 (11 Dec 2026)

- **Lyrics writer** (`/lyrics`): AI writes original structured lyrics (title, style tags, `[Intro]`/`[Verse]`/`[Chorus]`/`[Bridge]`/`[Outro]`). Gemini first, Groq fallback, model name in `GEMINI_MODEL`. Rewrite / rhyme / simplify / extend / translate actions, version history with undo, save draft (account or this device), send to Create. Needs `GEMINI_API_KEY` or `GROQ_API_KEY` — without a key the page shows an honest setup notice, never a fake result.
- **Create** (`/create`): Simple (one line) and Custom (title, lyrics, style tags, mood, language, voice, tempo, key, duration, instrumental switch, two versions) modes. Ideas are always saved on the device, never lost.
- **Player**: persistent bottom player with queue, loop, shuffle, synced lyrics (LRC when the song has them), queue restored from the last session (no autoplay).
- **Library** (`/library`): songs from the account (Supabase) merged with songs on this device, search + filters, play, rename, favourite, delete, MP3 / lyrics TXT / LRC download.
- **AI adapters**: one interface per provider (`src/lib/ai/lyrics.ts`, `src/lib/ai/music.ts`) so a provider can be swapped without rewriting the app. Daily limits: 5 songs/day signed in, 3/day as a guest.
- **Database**: `supabase/migrations/0002_phase2.sql` adds song/lyrics columns and indexes. The private `songs` Storage bucket must still be created in the Supabase dashboard.

### Song generation — not available yet (honest state)

The spec's music service, ACE-Step's cloud API (`api.acemusic.ai`), returns HTTP 410 "retired" on every task endpoint and new key sign-ups are paused. Free alternatives checked on 11 Dec 2026 and found unusable: Hugging Face (excluded by the owner for Phase 2 — HF voice work is a later phase; MusicGen is also instrumental-only and non-commercial), Riffusion API (private beta, key by email only), Mubert API (no free API tier), Pollinations audio (all music models paid-only; the old `acestep` model no longer exists), Boppy (website only, no public API), Suno/Udio/Soundraw/AIVA (paid, no free API). Full notes in `src/lib/ai/music.ts`.

So `/api/songs/generate` and `/api/songs/poll` return HTTP 503 `{"error": "unavailable", ...}` and the Create page shows that plainly and saves the idea. **No fake audio, no demo audio presented as AI output.** When a working free music service is found, replace `UnavailableMusic` in `src/lib/ai/music.ts` with a real adapter and flip `isMusicAvailable()` in `src/lib/ai/config.ts` — nothing else needs to change.

## What is NOT in Phase 2 (honestly still to come)

- **Phase 3:** Upload your own music, recording, mixer, all export formats, PWA.
- **Phase 4:** Voice consent check and singing in your own voice (Hugging Face Demucs / Seed-VC).
- **Phase 5:** Section editing, sharing, Explore page, polish, testing on a real Android phone.

There are no demo or sample songs, because no real songs have been generated yet. We do not show fake audio.

## Setup — do these 5 steps

You need a free Supabase account and a free Vercel account. Nothing here needs payment.

### 1. Create a free Supabase project

Go to https://supabase.com, sign in, and create a new project (free tier). Wait until it is ready.

### 2. Run the database setup (SQL)

In Supabase, open **SQL Editor** → **New query**. Open the file `supabase/migrations/0001_init.sql` in this repo, copy all of it, paste it into the SQL Editor, and press **Run**. This creates the tables, the security rules, and the automatic profile creation. Then do the same for `supabase/migrations/0002_phase2.sql` (song/lyrics columns and indexes). The private `songs` Storage bucket must be created in the dashboard: **Storage** → **New bucket** → name `songs`, private.

### 3. Turn on Google sign-in (optional, but recommended)

In Supabase, open **Authentication** → **Sign-in Providers** → turn on **Google**. You will need a Google Cloud OAuth client (free). Then, in the same place, add your site URL under **Site URL** and **Redirect URLs**, for example:

- Site URL: `https://tunecraft-eycdntbf6-dipeshkarki8292-3476s-projects.vercel.app`
- Redirect URL: `https://tunecraft-eycdntbf6-dipeshkarki8292-3476s-projects.vercel.app/auth/callback`

### 4. Set the env vars in Vercel

In Vercel, open your project → **Settings** → **Environment Variables**, and add:

| Name | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Settings → API → Publishable key (starts with `sb_publishable_…`) |
| `GEMINI_API_KEY` | Google AI Studio → https://aistudio.google.com/api-keys (free tier; makes AI lyrics work) |
| `GROQ_API_KEY` | Groq console → https://console.groq.com/keys (free tier; lyrics fallback if Gemini fails) |
| `GEMINI_MODEL` | Model name, e.g. `gemini-3.8-flash` (optional — this is the default) |

There is NO music-service key to add: song generation has no working free provider yet (see above), so do not add any `ACE_STEP_API_KEY`.

The old name for the publishable key was `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Use the new publishable key — Supabase is removing the old keys.

### 5. Redeploy

In Vercel, open **Deployments** and press **Redeploy** on the latest deployment. Sign-in will now work.

## Env vars (full list)

| Name | Needed for | Example |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Connecting to Supabase | `https://abcdefghijklm.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sign-in and database access from the browser | `sb_publishable_…` |
| `GEMINI_API_KEY` | AI lyrics (server only) | from Google AI Studio |
| `GROQ_API_KEY` | AI lyrics fallback (server only) | from the Groq console |
| `GEMINI_MODEL` | Lyrics model name (optional) | `gemini-3.8-flash` |

Copy `.env.example` to `.env.local` for local work and fill in your own values. Never commit `.env.local` or any real key to GitHub.

## Run it on your own computer

```bash
npm install
cp .env.example .env.local   # then fill in your keys
npm run dev                  # open http://localhost:3000
npm run build                # production build
npm run lint                 # code check
```

## Important notes

- The app does **not** crash if the Supabase keys are missing. Auth pages show "Setup needed — add your Supabase keys" and the rest of the site still works.
- Never put API keys in browser code or in GitHub. Keys live only in env vars.
- Voice features will only ever use your own voice, with your own live consent. No cloning real singers or other people.
- Storage buckets for song audio are created in the Supabase dashboard in Phase 2/3, not in SQL. See the note at the top of `supabase/migrations/0001_init.sql`.
