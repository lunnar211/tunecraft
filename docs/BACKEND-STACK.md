# Backend stack — TuneCraft

Audit/integration record (20 Dec 2026): OpenCode, GitHub, Neon,
Cloudflare, PostHog, Dodo Payments. Rule for every integration:
env-gated (off until the owner sets the variable in Vercel), no
keys or secrets in code/chat/GitHub, free tiers only, and nothing
added that duplicates a working service.

| Service | Status here | Owner tap to activate |
|---|---|---|
| GitHub | Repo lunnar211/tunecraft + CI workflow (lint, tests, build) | None — runs on push |
| OpenCode | opencode.json added (instructions -> this doc) | Install OpenCode locally; own login |
| Cloudflare | Deferred: no AI/abuse surface needs Workers AI (Gemini/Groq/HF cover lyrics/songs) and guest-first UX should not gain a captcha. Turnstile is the named option if abuse appears | Only if abuse appears: Turnstile site + TURNSTILE_SECRET_KEY/NEXT_PUBLIC_TURNSTILE_SITE_KEY in Vercel, plus code |
| PostHog | NOT added: Umami (env-gated, cookieless) already covers analytics. PostHog documented as the alternative if funnel/product analytics is ever needed — pageview-only, autocapture/recording off, no identify/PII/query strings | Only if decided later: PostHog project + code change for NEXT_PUBLIC_POSTHOG_KEY/HOST |
| Neon | INTEGRATED as env-gated standby health check only (SELECT 1 via Neon HTTP API, GET /api/health/db; status enum only, no data read/written). Supabase stays primary — duplicating it into Neon without a sync design would create two disagreeing databases, so no live migration/sync. Off until DATABASE_URL set | Create free Neon project, copy its connection string into Vercel as DATABASE_URL (never chat/code), redeploy; health shows ok |
| Dodo Payments | Deferred: TuneCraft is free/guest-first, no paid product to sell yet. No checkout added to a free site | Only with a real paid plan: Dodo products/webhook + env vars + code |

## Notes
Analytics/error rules already in `src/lib/observability.ts`:
path-only, never lyrics/voice/query strings. Keep that bar for any
future integration.

## Secrets rule
Real values live only in Vercel environment variables (or the
provider dashboard). `.env.example` lists names with empty values.
Anything pasted in chat is treated as exposed and must be rotated.

## OpenCode
`opencode.json` points the OpenCode dev tool at this file so an
agent session starts with the backend rules above. It contains no
keys; provider keys for OpenCode itself stay in the owner's own
OpenCode login/config on their machine, never in this repo.

## GitHub CI
`docs/github-ci.yml` is the ready CI workflow. OWNER TAP (one time): in GitHub, Add file -> `.github/workflows/ci.yml`, paste that file's contents, commit — the push credential here lacks GitHub's `workflow` scope, so it cannot create workflow files. Once added it runs on push/PR: `npm ci` (cached),
lint, tests, and a production build with dummy placeholder env
values only — CI never sees real secrets.

## Database matrix
Supabase primary (auth/RLS/storage) · Neon standby health-only · no other DB.
