// Optional Neon Postgres standby — env-gated health check only.
//
// Supabase stays the primary database (auth/RLS/storage). Neon is
// NOT a second source of truth: duplicating Supabase data into
// Neon without a sync design would create two disagreeing
// databases. The one genuine code path today is verifying the
// standby is reachable (SELECT 1) when DATABASE_URL is set, via
// Neon's HTTP SQL API — no driver dependency, no data read/written,
// no connection string ever returned to a client or logged.
// Off (no network call) until the owner sets DATABASE_URL in Vercel.

export type NeonStatus = "not-configured" | "ok" | "error";

export async function neonHealth(
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<NeonStatus> {
  const url = (env.DATABASE_URL ?? "").trim();
  if (!url) return "not-configured";
  let host: string;
  try {
    host = new URL(url).host;
    if (!host.endsWith(".neon.tech")) return "error";
  } catch {
    return "error";
  }
  try {
    const res = await fetchFn(`https://${host}/sql`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Neon-Connection-String": url,
      },
      body: JSON.stringify({ query: "SELECT 1 AS ok", params: [] }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? "ok" : "error";
  } catch {
    return "error";
  }
}
