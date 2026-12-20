# TuneCraft — Craft your tune.

TuneCraft is an AI music studio. Write lyrics, generate songs, and sing in your own voice — all in one place. It works in Nepali, Hindi, English and more.

**Phase 3 (11 Dec 2026): real song generation is live** — a free Hugging Face ACE-Step engine makes full songs from your idea and lyrics, turns your own singing into a produced song, and powers remix/fix-a-part editing. Plus a Learn section with playable piano, beat maker, tuner and ear training, and installable PWA app support. See "Phase 3" below.

**Live site:** https://tunecraft-iota.vercel.app
**Tech:** Next.js 16 + React 19 + TypeScript + Tailwind CSS v4, Supabase Auth, Framer Motion, lucide-react. Hosted on Vercel (free tier).

> Note: `tunecraft.vercel.app` is a different site (a music shop) and is NOT this app. This app lives at `tunecraft-iota.vercel.app`.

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

## Phase 3 (11 Dec 2026) — free song engine + musician tools

### Song generation — free Hugging Face ACE-Step engine

Song generation is unlimited — no daily limit for guests or signed-in users. It runs on several free Hugging Face ACE-Step Spaces tried in order (`src/lib/ai/music.ts`), so one Space's free quota running out does not stop songs; if every engine is busy, the song waits in line and retries automatically. It needs one server-only env var: `HF_TOKEN` (a free Hugging Face access token, Read permission is enough). Optional `HF_SPACE_URL` / `HF_SPACE_URLS` override the Space list. deAPI (`DEAPI_API_KEY`) stays wired as the final fallback. The Voice Coach (`/coach`) adds a daily warm-up, live pitch practice with scoring, a range finder, 7/14/30-day plans and an AI Instructor chat (Gemini/Groq keys, same as lyrics).

- **Create Pro**: genre + instrument chips (Madal, Sarangi, Bansuri, Panche Baja, Sitar, Erhu, Koto and 20+ more), mood, 36 vocal languages (Nepali, Hindi, Maithili, Bhojpuri, Newari, Tamang, Rai, Limbu and world languages), female/male/duet/choir/instrumental, tempo, key, 30–180s duration. Choices really go into the caption sent to the model.
- **Voice — "Sing it, AI makes the song"** (`/voice`): record in the browser or upload MP3/WAV/M4A/OGG (max 10 MB). The engine re-performs your singing as a full produced song in your chosen style (Space `/cover`). Honest limit: this is not exact voice cloning or auto-tune of your raw recording — those come later. Includes a vocal warm-up / pitch practice tool (reference notes + live mic pitch).
- **Song editing**: `POST /api/songs/remix` remixes an existing song into a new genre/instruments/language or repaints ("fixes") a chosen time range (Space `/repaint`). Results save as new songs.
- **My Style presets**: save named style presets (genre + instruments + mood + voice + language) on the device, apply in one tap; an auto-suggested preset is built from your favourites. These are style presets, not voice personas.
- **For You recommendations**: favourite genres/moods/instruments/languages are derived from your own songs and saved ideas on the device; suggested ideas prefill Create. No history → popular starter ideas, labelled as such.
- **Explore**: a gallery of 12 curated style presets (Nepali folk wedding, dohori, lo-fi study, kids counting song, devotional morning, EDM party, jazz café, cinematic trailer…) that prefill Create.
- **Downloads**: WAV songs download as `.wav` with the correct name (never mislabelled as MP3); lyrics TXT and LRC downloads stay.
- **Daily limits**: guests 3 songs/day on the device, signed-in users 5/day. The free engine also has its own Hugging Face quota — if it is reached, the site says so plainly and asks you to try later. No fake songs, ever.

### Learn (`/learn`) — free music lessons + tools

Original simple-English lessons: notes & octaves (Sa Re Ga Ma Pa Dha Ni Sa), scales, chords, rhythm & tempo, song structure, Nepali instruments guide (madal, sarangi, bansuri, harmonium, panche baja, tungna), lyric writing, and how AI song generation works. Working client-side tools (WebAudio, no audio files):

- Playable 2-octave piano (touch, mouse, computer keys)
- Metronome (BPM slider, tap tempo, 2/4 · 3/4 · 4/4 · 6/8)
- Chord finder (8 chord types) + scale explorer (7 scales), highlighted on the piano
- Beat maker: 16-step sequencer, synthesized kick/snare/hat/clap, Pop/Hip-Hop/EDM/Dohori/Bhajan presets
- Instrument tuner: mic pitch detection with cents needle + Guitar/Ukulele/Violin/Bansuri reference tones
- Ear training game: guess the interval, score + streak

### PWA app

TuneCraft is installable on Android and iOS home screens (`src/app/manifest.ts`, 192/512 + maskable + Apple touch icons generated from the logo). It is **manifest-only, no service worker** — the site always loads fresh, so nobody gets stuck on a stale cached version. Settings has an "Install the app" section (real install button where the browser offers one, instructions otherwise).

### No login needed + Spotify-style listening (11 Dec 2026)

- **No account needed for anything**: create, voice, lyrics, library,
  downloads, Learn — all work as a guest. Sign-in (Google via Supabase)
  is optional, for account sync later. Generation keeps a fair free
  daily limit (guest 3/day on a device) because it runs on the owner's
  personal free Hugging Face quota.
- **Liked Songs** (`/liked`): heart any song; play all / shuffle; export
  as a file.
- **Playlists** (`/playlists`): create/rename/delete, reorder, generated
  covers, total duration, **export/import as a `.tunecraft-playlist.json`
  file** (songs embedded, validated on import).
- **Search** (`/search`): your songs, playlists, Explore ideas, genres
  and moods, plus genre/mood browse cards.
- **Recently Played** on Home/Library with clear-history.
- **Player**: Up-next queue view (remove/reorder/clear), sleep timer
  (5–60 min or end of song), equalizer presets (Flat/Bass/Vocal/Treble/
  Chill; honest Flat fallback when a song's audio source blocks EQ),
  song menus everywhere (play next, queue, like, playlist, download,
  share, lyrics/karaoke).

### Honest limits (still to come)

- No stem separation yet. No true voice cloning or auto-tune yet.
- Free daily generation depends on the Hugging Face quota.
- Signed-in song storage needs the Supabase project + private `songs` bucket (setup below); guests' songs live on their device.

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
| `EXPLABS_API_KEY` | Optional — Experiential Labs key; text fallback after Gemini/Groq (lyrics, coach, studio). `EXPLABS_MODEL` optional, default `experiential-medium` |
| `GEMINI_MODEL` | Model name, e.g. `gemini-3.8-flash` (optional — this is the default) |
| `HF_TOKEN` | Hugging Face → Settings → Access Tokens → create a **Read** token (free; makes song generation work) |
| `HF_SPACE_URL` / `HF_SPACE_URLS` | Optional — override the free ACE-Step Space list (defaults built in) |
| `DEAPI_API_KEY` | Optional fallback music provider (deapi.ai) |

`HF_TOKEN` is the one key that turns song generation on. Without it (and without `DEAPI_API_KEY`) the Create page shows an honest setup notice and saves your idea — it never fakes a song.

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
| `EXPLABS_API_KEY` | Optional text fallback after Gemini/Groq (server only) | from Experiential Labs |
| `EXPLABS_MODEL` | Experiential Labs model name (optional) | `experiential-medium` |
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

## Optional analytics + error tracking (free, off by default)

Two open-source tools from Dipesh's video are wired in but stay
completely off until their env vars are set in Vercel — no script,
no network calls, no cookies:

- **Umami** (cookieless visitor analytics): free account at
  cloud.umami.is → add the website → paste its Website ID as
  `NEXT_PUBLIC_UMAMI_WEBSITE_ID` in Vercel → redeploy. Optional
  `NEXT_PUBLIC_UMAMI_HOST` for a self-hosted Umami later.
- **GlitchTip** (error tracking, Sentry-compatible): free account
  at app.glitchtip.com → create a project → paste its DSN as
  `NEXT_PUBLIC_GLITCHTIP_DSN` in Vercel → redeploy. Reports hold
  the error message, stack and page path only — never lyrics,
  voice data, or anything a visitor typed.

Same pattern can be copied to the other sites later (one env var
per site in Vercel; Umami free cloud covers 1 website, so start
with the site that matters most). Full plan:
`~/workspace/your_files/open-source-tools-plan/Open-Source-Tools-Plan.md`.

## Backend stack

OpenCode, GitHub CI, Neon, Cloudflare, PostHog and Dodo Payments status, env vars and owner taps: see [docs/BACKEND-STACK.md](docs/BACKEND-STACK.md).
