# TuneCraft — Craft your tune.

TuneCraft is an AI music studio. Write lyrics, generate songs, and sing in your own voice — all in one place. It works in Nepali, Hindi, English and more.

This is **Phase 1**: the design, the landing page, accounts (sign-in / sign-up), and the database. Song generation arrives in Phase 2.

**Live site:** https://tunecraft.vercel.app
**Tech:** Next.js 16 + React 19 + TypeScript + Tailwind CSS v4, Supabase Auth, Framer Motion, lucide-react. Hosted on Vercel (free tier).

## What is in Phase 1

- Landing page with a working prompt box — type a song idea and it takes you to Create with the idea carried over.
- Sign-in and sign-up with email + password and Google. Sign-out. Session refresh.
- Create page: your idea is saved on your device (localStorage). Language and style fields are shown but marked as Phase 2. No fake Generate button — an honest note says generation arrives in Phase 2.
- Lyrics, Library, Voice, Explore and Settings pages: honest pages that say what arrives in the next phase and what you can do now.
- Bottom player bar with an honest empty state ("No song playing yet").
- Terms and Privacy pages in plain English.
- Dark studio look (light theme toggle included), mobile bottom tab bar, keyboard navigation and reduced-motion support.
- Database: `profiles`, `songs`, `lyrics_drafts` tables with Row Level Security. See `supabase/migrations/0001_init.sql`.

## What is NOT in Phase 1 (honestly still to come)

- **Phase 2:** AI lyrics writer, song generation, player, library, MP3 download.
- **Phase 3:** Upload your own music, recording, mixer, all export formats, PWA.
- **Phase 4:** Voice consent check and singing in your own voice.
- **Phase 5:** Section editing, sharing, Explore page, polish, testing on a real Android phone.

There are no demo or sample songs in Phase 1, because no real songs have been generated yet. We do not show fake audio.

## Setup — do these 5 steps

You need a free Supabase account and a free Vercel account. Nothing here needs payment.

### 1. Create a free Supabase project

Go to https://supabase.com, sign in, and create a new project (free tier). Wait until it is ready.

### 2. Run the database setup (SQL)

In Supabase, open **SQL Editor** → **New query**. Open the file `supabase/migrations/0001_init.sql` in this repo, copy all of it, paste it into the SQL Editor, and press **Run**. This creates the tables, the security rules, and the automatic profile creation.

### 3. Turn on Google sign-in (optional, but recommended)

In Supabase, open **Authentication** → **Sign-in Providers** → turn on **Google**. You will need a Google Cloud OAuth client (free). Then, in the same place, add your site URL under **Site URL** and **Redirect URLs**, for example:

- Site URL: `https://tunecraft.vercel.app`
- Redirect URL: `https://tunecraft.vercel.app/auth/callback`

### 4. Set the two env vars in Vercel

In Vercel, open your project → **Settings** → **Environment Variables**, and add:

| Name | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Settings → API → Publishable key (starts with `sb_publishable_…`) |

The old name for the publishable key was `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Use the new publishable key — Supabase is removing the old keys.

### 5. Redeploy

In Vercel, open **Deployments** and press **Redeploy** on the latest deployment. Sign-in will now work.

## Env vars (full list)

| Name | Needed for | Example |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Connecting to Supabase | `https://abcdefghijklm.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sign-in and database access from the browser | `sb_publishable_…` |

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
