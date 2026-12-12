// Optional, privacy-friendly observability — OFF by default.
//
// Umami analytics (cookieless) turns on only when
// NEXT_PUBLIC_UMAMI_WEBSITE_ID is set in Vercel. GlitchTip error
// tracking (Sentry-compatible, open source) turns on only when
// NEXT_PUBLIC_GLITCHTIP_DSN is set. With neither set this module
// does nothing: no script, no network calls, no cookies.
//
// Why a tiny custom reporter instead of @sentry/nextjs: the SDK
// adds a large client bundle to every page, which slows the site
// for everyone. GlitchTip accepts the standard Sentry envelope
// format, so ~80 lines of fetch give us grouped error reports
// with almost zero weight. Trade-off: no source-map upload, no
// performance tracing, no session replay — we only need "what
// broke, where, for real visitors".
//
// Privacy rules: reports contain the error message, stack trace
// and page PATH only. Never lyrics, voice data, song titles,
// query strings, or anything a visitor typed.

const UMAMI_WEBSITE_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID ?? "";
const UMAMI_HOST = (
  process.env.NEXT_PUBLIC_UMAMI_HOST ?? "https://cloud.umami.is"
).replace(/\/+$/, "");
const GLITCHTIP_DSN = process.env.NEXT_PUBLIC_GLITCHTIP_DSN ?? "";

export const analyticsEnabled = UMAMI_WEBSITE_ID.length > 0;
export const errorTrackingEnabled = GLITCHTIP_DSN.length > 0;

/** Load the Umami script (browser only, once). No-op when unset. */
export function loadAnalytics(): void {
  if (!analyticsEnabled || typeof document === "undefined") return;
  if (document.querySelector("script[data-tunecraft-umami]")) return;
  const script = document.createElement("script");
  script.defer = true;
  script.src = `${UMAMI_HOST}/script.js`;
  script.dataset.websiteId = UMAMI_WEBSITE_ID;
  // Respect Do Not Track and never send query strings (they can
  // contain search text a visitor typed).
  script.dataset.doNotTrack = "true";
  script.dataset.excludeSearch = "true";
  script.dataset.tunecraftUmami = "1";
  document.head.appendChild(script);
}

type UmamiWindow = Window & {
  umami?: { track: (eventName: string) => void };
};

/**
 * Count a named action in Umami, e.g. trackEvent("song-created").
 * Names only, never properties: properties cost extra events on
 * the free plan and risk leaking user content.
 */
export function trackEvent(eventName: string): void {
  if (!analyticsEnabled || typeof window === "undefined") return;
  try {
    (window as UmamiWindow).umami?.track(eventName.slice(0, 50));
  } catch {
    // Analytics must never break the app.
  }
}

// --- GlitchTip (Sentry envelope) error reporting ---

type DsnParts = { publicKey: string; host: string; projectId: string };

function parseDsn(dsn: string): DsnParts | null {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/\//g, "");
    if (!url.username || !projectId) return null;
    return {
      publicKey: url.username,
      host: `${url.protocol}//${url.host}`,
      projectId,
    };
  } catch {
    return null;
  }
}

const sentMessages = new Set<string>();
let sentCount = 0;
const MAX_REPORTS_PER_SESSION = 10;

function scrub(text: string, maxLength: number): string {
  // Strip anything that looks like an email or a long token, and
  // cap length so a huge message can never bloat a report.
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[token]")
    .slice(0, maxLength);
}

/**
 * Send one error report to GlitchTip. Safe to call anywhere:
 * no-op when the DSN is unset, throttled, deduped, and it never
 * throws. `source` is a short label like "window" or "api".
 */
export function reportError(error: unknown, source = "app"): void {
  if (!errorTrackingEnabled) return;
  try {
    const dsn = parseDsn(GLITCHTIP_DSN);
    if (!dsn) return;

    const err =
      error instanceof Error ? error : new Error(String(error ?? "Unknown"));
    const message = scrub(err.message || err.name || "Unknown error", 300);
    const dedupeKey = `${source}:${message}`;
    if (sentMessages.has(dedupeKey) || sentCount >= MAX_REPORTS_PER_SESSION) {
      return;
    }
    sentMessages.add(dedupeKey);
    sentCount += 1;

    const eventId = crypto.randomUUID().replace(/-/g, "");
    const pagePath =
      typeof window !== "undefined" ? window.location.pathname : "server";
    const event = {
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: "javascript",
      level: "error",
      logger: "tunecraft",
      exception: {
        values: [
          {
            type: scrub(err.name || "Error", 100),
            value: message,
            stacktrace: err.stack
              ? { frames: [{ filename: scrub(err.stack, 2000) }] }
              : undefined,
          },
        ],
      },
      request: { url: pagePath },
      tags: { source: source.slice(0, 30) },
    };
    const payload = JSON.stringify(event);
    const envelope = [
      JSON.stringify({
        event_id: eventId,
        sent_at: new Date().toISOString(),
        dsn: GLITCHTIP_DSN,
      }),
      JSON.stringify({ type: "event", length: payload.length }),
      payload,
    ].join("\n");

    void fetch(
      `${dsn.host}/api/${dsn.projectId}/envelope/?sentry_key=${dsn.publicKey}&sentry_version=7`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-sentry-envelope" },
        body: envelope,
        keepalive: true,
      },
    ).catch(() => {
      // Reporting must never break the app.
    });
  } catch {
    // Reporting must never break the app.
  }
}
